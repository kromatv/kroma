//! The exchange with a certificate authority (ACME, RFC 8555) that ends in a
//! certificate for one public address (RFC 8738) or one name.

mod http;

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use async_trait::async_trait;
use instant_acme::{
    Account, AccountCredentials, AuthorizationHandle, AuthorizationStatus, ChallengeType, Error,
    NewAccount, NewOrder, Order, OrderStatus, RetryPolicy,
};
use rcgen::{CertificateParams, CustomExtension, DistinguishedName, KeyPair};
use rustls::sign::CertifiedKey;
use serde::{Deserialize, Serialize};

use crate::shown::{Shown, paired};
use crate::subject::Subject;
use crate::{private, provider};
use http::Outbound;

/// Let's Encrypt, which signs certificates for an address for free.
pub const LETS_ENCRYPT: &str = "https://acme-v02.api.letsencrypt.org/directory";

/// Why the core calls a certificate authority.
pub const PURPOSE: &str = "certificate";

const PATIENCE: Duration = Duration::from_secs(120);
const FORGOTTEN: &str = "urn:ietf:params:acme:error:accountDoesNotExist";

/// Whoever has to know which account a certificate is about to be asked from,
/// because it tells the authorities that no other account may (RFC 8657).
#[async_trait]
pub trait Herald: Send + Sync {
    /// Returns once the authority can rely on it. `account` is the account's URL.
    async fn asking_from(&self, account: &str) -> Result<()>;
}

/// A certificate authority and the account this server holds there.
pub struct Authority {
    directory: String,
    account: PathBuf,
    herald: Option<Box<dyn Herald>>,
}

/// A certificate as the authority signed it, both halves in PEM.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Signed {
    pub(crate) chain: String,
    pub(crate) key: String,
}

#[derive(Serialize, Deserialize)]
struct Registered {
    directory: String,
    credentials: AccountCredentials,
}

struct Answering<'a>(&'a Shown);

impl Drop for Answering<'_> {
    fn drop(&mut self) {
        self.0.answer_with(None);
    }
}

impl Authority {
    /// The authority whose ACME directory is at `directory`, with this server's
    /// account kept in the file at `account`.
    pub fn new(directory: String, account: PathBuf) -> Self {
        Self {
            directory,
            account,
            herald: None,
        }
    }

    /// The same authority, asked for nothing before `herald` was told.
    pub fn told_by(self, herald: impl Herald + 'static) -> Self {
        Self {
            herald: Some(Box::new(herald)),
            ..self
        }
    }

    /// A certificate for `subject`, once the authority has reached this server
    /// there on port 443 and been shown the answer through `shown`.
    pub(crate) async fn sign<S: Subject>(&self, subject: &S, shown: &Shown) -> Result<Signed> {
        provider::install_crypto_provider();
        let mut order = self.order(subject).await?;
        let answering = Answering(shown);
        prove(&mut order, subject, shown).await?;
        drop(answering);
        let key = order.finalize().await.context("the order")?;
        let chain = order
            .poll_certificate(&patient())
            .await
            .context("the certificate")?;
        Ok(Signed { chain, key })
    }

    async fn order<S: Subject>(&self, subject: &S) -> Result<Order> {
        let account = self.heralded(self.account().await?).await?;
        let asked = [subject.identifier()];
        let mut order = NewOrder::new(&asked);
        if let Some(profile) = S::profile() {
            order = order.profile(profile);
        }
        match account.new_order(&order).await {
            Err(Error::Api(problem)) if problem.r#type.as_deref() == Some(FORGOTTEN) => {
                let account = self.heralded(self.register().await?).await?;
                account.new_order(&order).await
            }
            answered => answered,
        }
        .context("the authority refused the order")
    }

    async fn heralded(&self, account: Account) -> Result<Account> {
        if let Some(herald) = &self.herald {
            herald.asking_from(account.id()).await?;
        }
        Ok(account)
    }

    async fn account(&self) -> Result<Account> {
        match self.registered() {
            Some(credentials) => Account::builder_with_http(Box::new(Outbound))
                .from_credentials(credentials)
                .await
                .context("the certificate authority could not be reached"),
            None => self.register().await,
        }
    }

    fn registered(&self) -> Option<AccountCredentials> {
        let kept = std::fs::read(&self.account).ok()?;
        let registered: Registered = serde_json::from_slice(&kept).ok()?;
        (registered.directory == self.directory).then_some(registered.credentials)
    }

    async fn register(&self) -> Result<Account> {
        let nobody_to_write_to = NewAccount {
            contact: &[],
            terms_of_service_agreed: true,
            only_return_existing: false,
        };
        let (account, credentials) = Account::builder_with_http(Box::new(Outbound))
            .create(&nobody_to_write_to, self.directory.clone(), None)
            .await
            .context("the certificate authority could not be reached")?;
        let registered = Registered {
            directory: self.directory.clone(),
            credentials,
        };
        private::write(&self.account, &serde_json::to_vec(&registered)?)
            .context("the account could not be kept")?;
        Ok(account)
    }
}

fn patient() -> RetryPolicy {
    RetryPolicy::new().timeout(PATIENCE)
}

async fn prove<S: Subject>(order: &mut Order, subject: &S, shown: &Shown) -> Result<()> {
    let mut authorizations = order.authorizations();
    while let Some(authorization) = authorizations.next().await {
        answer(authorization?, subject, shown).await?;
    }
    if order.poll_ready(&patient()).await? == OrderStatus::Ready {
        return Ok(());
    }
    bail!(
        "the authority could not check the address: {}",
        why(order).await.unwrap_or_else(|| "no reason given".into())
    )
}

async fn answer<S: Subject>(
    mut asked: AuthorizationHandle<'_>,
    subject: &S,
    shown: &Shown,
) -> Result<()> {
    if asked.status == AuthorizationStatus::Valid {
        return Ok(());
    }
    let mut challenge = asked
        .challenge(ChallengeType::TlsAlpn01)
        .context("the authority does not check addresses over TLS")?;
    let digest = challenge.key_authorization().digest();
    shown.answer_with(Some(proof(subject, digest.as_ref())?));
    challenge.set_ready().await?;
    Ok(())
}

fn proof<S: Subject>(subject: &S, digest: &[u8]) -> Result<Arc<CertifiedKey>> {
    let mut params = CertificateParams::default();
    params.distinguished_name = DistinguishedName::new();
    params.subject_alt_names = vec![subject.alternative_name()?];
    params.custom_extensions = vec![CustomExtension::new_acme_identifier(digest)];
    let key = KeyPair::generate()?;
    let certificate = params.self_signed(&key)?;
    paired(certificate.pem().as_bytes(), key.serialize_pem().as_bytes())
}

async fn why(order: &mut Order) -> Option<String> {
    let mut authorizations = order.authorizations();
    let mut authorization = authorizations.next().await?.ok()?;
    let state = authorization.refresh().await.ok()?;
    let refused = state
        .challenges
        .iter()
        .find_map(|challenge| challenge.error.as_ref())?;
    refused.detail.clone()
}

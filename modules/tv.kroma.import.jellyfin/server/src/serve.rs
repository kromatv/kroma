use std::sync::Arc;

use kroma::db::Pool;
use kroma::points::{
    importer, ConnectAsk, Connected, DiscoverAsk, Discovered, ForgetAsk, PlayPage, PlaysAsk,
    StatePage, StatesAsk, Survey, SurveyAsk, TitlePage, TitlesAsk, Unlock, UnlockAsk,
    UnlockRefusal,
};
use kroma::{blocking, Ctx, Result};
use kroma_lan_probe::{Lan, Udp};

use crate::dialect::Dialect;
use crate::discover::discover;
use crate::web::{Live, Web};
use crate::{sign_ins, Importer};

/// The `importer` point answered for the servers one [`Dialect`] speaks to,
/// over the module's own database of sign-ins.
#[derive(Clone)]
pub struct Reader {
    web: Arc<dyn Web>,
    lan: Arc<dyn Lan>,
    dialect: &'static Dialect,
}

impl Reader {
    pub fn new(dialect: &'static Dialect) -> Self {
        Self::reaching(Arc::new(Live), Arc::new(Udp), dialect)
    }

    pub(crate) fn reaching(
        web: Arc<dyn Web>,
        lan: Arc<dyn Lan>,
        dialect: &'static Dialect,
    ) -> Self {
        Self { web, lan, dialect }
    }

    async fn run<T: Send + 'static>(
        &self,
        ctx: &Ctx,
        work: impl FnOnce(&Importer) -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T> {
        let importer = Importer {
            store: Pool::clone(&ctx.store()),
            web: Arc::clone(&self.web),
            dialect: self.dialect,
        };
        blocking(move || Ok(work(&importer)?)).await
    }
}

impl importer::Provider for Reader {
    async fn discover(&self, ctx: Ctx, ask: DiscoverAsk) -> Result<Discovered> {
        let lan = Arc::clone(&self.lan);
        self.run(&ctx, move |importer| {
            discover(lan.as_ref(), importer.dialect, &ask)
        })
        .await
    }

    async fn connect(&self, ctx: Ctx, ask: ConnectAsk) -> Result<Connected> {
        self.run(&ctx, move |importer| importer.connect(&ask)).await
    }

    async fn survey(&self, ctx: Ctx, ask: SurveyAsk) -> Result<Survey> {
        self.run(&ctx, move |importer| importer.survey(&ask)).await
    }

    async fn titles(&self, ctx: Ctx, ask: TitlesAsk) -> Result<TitlePage> {
        self.run(&ctx, move |importer| importer.titles(&ask)).await
    }

    async fn states(&self, ctx: Ctx, ask: StatesAsk) -> Result<StatePage> {
        self.run(&ctx, move |importer| importer.states(&ask)).await
    }

    async fn plays(&self, ctx: Ctx, ask: PlaysAsk) -> Result<PlayPage> {
        self.run(&ctx, move |importer| importer.plays(&ask)).await
    }

    async fn unlock(&self, _ctx: Ctx, _ask: UnlockAsk) -> Result<Unlock> {
        Ok(Unlock::Refused {
            reason: UnlockRefusal::NotLocked,
            message: None,
        })
    }

    async fn forget(&self, ctx: Ctx, ask: ForgetAsk) -> Result<()> {
        self.run(&ctx, move |importer| {
            sign_ins::forget(&importer.store, &ask.sign_in)
        })
        .await
    }
}

#[cfg(test)]
mod tests;

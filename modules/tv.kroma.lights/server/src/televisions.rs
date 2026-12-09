//! The televisions an account reaches the network of its home through: its
//! own, while KROMA is open on them.

use kroma::prelude::*;

#[kroma::dto]
pub struct Television {
    id: String,
    name: String,
}

pub async fn own_televisions(ctx: &Ctx, account: &str) -> Result<Vec<String>> {
    let (asked, account) = (ctx.clone(), account.to_string());
    kroma::blocking(move || Ok(asked.lan_televisions_of(&account))).await
}

#[kroma::get("/hue/televisions")]
pub async fn televisions(ctx: Ctx, user: User) -> Result<Vec<Television>> {
    let listening = own_televisions(&ctx, &user.id).await?;
    let known: Vec<Television> = ctx
        .store()
        .all(
            "SELECT id, name FROM devices WHERE account = ?1",
            (user.id.clone(),),
        )
        .await?;
    Ok(listening
        .into_iter()
        .map(|id| {
            let name = known
                .iter()
                .find(|device| device.id == id)
                .map_or_else(|| id.clone(), |device| device.name.clone());
            Television { id, name }
        })
        .collect())
}

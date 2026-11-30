use std::sync::Arc;

use kroma::db::Pool;
use kroma::points::{
    importer, ConnectAsk, Connected, DiscoverAsk, Discovered, ForgetAsk, PlayPage, PlaysAsk,
    StatePage, StatesAsk, Survey, SurveyAsk, TitlePage, TitlesAsk, Unlock, UnlockAsk,
};
use kroma::primitives::now_ms;
use kroma::{blocking, Ctx, Result};
use kroma_lan_probe::{Lan, Udp};

use crate::discover::discover;
use crate::plex::Plex;
use crate::web::{Live, Web};

#[derive(Clone)]
pub(crate) struct Reader {
    web: Arc<dyn Web>,
    lan: Arc<dyn Lan>,
}

impl Reader {
    pub(crate) fn new() -> Self {
        Self::reaching(Arc::new(Live), Arc::new(Udp))
    }

    pub(crate) fn reaching(web: Arc<dyn Web>, lan: Arc<dyn Lan>) -> Self {
        Self { web, lan }
    }

    fn plex(&self, ctx: &Ctx) -> Plex {
        Plex::new(Arc::clone(&self.web), Pool::clone(&ctx.store()))
    }
}

impl importer::Provider for Reader {
    async fn discover(&self, _ctx: Ctx, ask: DiscoverAsk) -> Result<Discovered> {
        let lan = Arc::clone(&self.lan);
        blocking(move || Ok(discover(lan.as_ref(), &ask)?)).await
    }

    async fn connect(&self, ctx: Ctx, ask: ConnectAsk) -> Result<Connected> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.connect(&ask, now_ms() / 1000)?)).await
    }

    async fn survey(&self, ctx: Ctx, ask: SurveyAsk) -> Result<Survey> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.survey(&ask)?)).await
    }

    async fn titles(&self, ctx: Ctx, ask: TitlesAsk) -> Result<TitlePage> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.titles(&ask)?)).await
    }

    async fn states(&self, ctx: Ctx, ask: StatesAsk) -> Result<StatePage> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.states(&ask)?)).await
    }

    async fn plays(&self, ctx: Ctx, ask: PlaysAsk) -> Result<PlayPage> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.plays(&ask)?)).await
    }

    async fn unlock(&self, ctx: Ctx, ask: UnlockAsk) -> Result<Unlock> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.unlock(&ask)?)).await
    }

    async fn forget(&self, ctx: Ctx, ask: ForgetAsk) -> Result<()> {
        let plex = self.plex(&ctx);
        blocking(move || Ok(plex.forget(&ask)?)).await
    }
}

#[cfg(test)]
mod tests;

//! What a rule matches, and what is kept from it whatever the rule says.

use std::collections::HashMap;

use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma_module_sdk::db::started_sql;
use kroma_module_sdk::domain::DEFAULT_RESUME_PERCENT;

use crate::claims::Claims;
use crate::keeps::Keeps;
use crate::rules::{self, Rule};

pub const MS_A_DAY: i64 = 24 * 60 * 60 * 1000;
const DAYS_A_FOLLOWER_COUNTS: i64 = 90;

/// A film or an episode a rule matched.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Match {
    pub item: String,
    pub show: Option<String>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub episode_end: Option<u32>,
    pub tmdb: Option<i64>,
    pub last_played: i64,
    #[serde(default)]
    pub days: i64,
}

impl Match {
    /// Whether its file holds the episode numbered `number`.
    pub fn holds(&self, number: u32) -> bool {
        self.episode
            .is_some_and(|first| (first..=self.episode_end.unwrap_or(first)).contains(&number))
    }
}

/// What is kept whatever a rule says, beyond what the people who watch keep.
struct Kept {
    keeps: Keeps,
    claims: Claims,
}

impl Kept {
    async fn read(ctx: &Ctx) -> Result<Self> {
        Ok(Self {
            keeps: Keeps::read(ctx).await?,
            claims: Claims::read(ctx).await?,
        })
    }

    fn lets_go(&self, found: &Match) -> bool {
        !self.keeps.hold(found) && !self.claims.hold(found)
    }
}

/// Everything the rules at work match, by item.
pub async fn every(ctx: &Ctx) -> Result<HashMap<String, Match>> {
    let kept = Kept::read(ctx).await?;
    let mut found = HashMap::new();
    for rule in rules::at_work(ctx).await? {
        let matched = of_rule(ctx, &rule, None).await?.into_iter();
        let free = matched.filter(|one| kept.lets_go(one));
        found.extend(free.map(|one| (one.item.clone(), one)));
    }
    Ok(found)
}

/// Whether `item` of `library` still matches a rule at this moment.
pub async fn still(ctx: &Ctx, library: &str, item: &str) -> Result<bool> {
    let at_work = rules::at_work(ctx).await?;
    let Some(rule) = at_work.iter().find(|rule| rule.library == library) else {
        return Ok(false);
    };
    let kept = Kept::read(ctx).await?;
    let matched = of_rule(ctx, rule, Some(item)).await?;
    Ok(matched.iter().any(|one| kept.lets_go(one)))
}

async fn of_rule(ctx: &Ctx, rule: &Rule, only: Option<&str>) -> Result<Vec<Match>> {
    let host = ctx.clone();
    let resume =
        kroma::blocking(move || Ok(host.setting_i64("resumeThreshold", DEFAULT_RESUME_PERCENT)));
    let sql = include_str!("matches.sql").replace("{started}", &started_sql(resume.await?));
    let now = now_ms();
    let asked = (
        rule.library.clone(),
        now - rule.days * MS_A_DAY,
        now - DAYS_A_FOLLOWER_COUNTS * MS_A_DAY,
        only.map(str::to_string),
    );
    let mut matched: Vec<Match> = ctx.db().all(&sql, asked).await?;
    for one in &mut matched {
        one.days = rule.days;
    }
    Ok(matched)
}

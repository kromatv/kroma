__DB_USE__use kroma::prelude::*;
__SCHEMA__
pub struct __STRUCT__;

impl Module for __STRUCT__ {
    fn routes(&self) -> Routes {
        routes![hello]
    }
__STEPS__}

#[kroma::dto]
struct Hello {
    answer: String,
}

#[kroma::get("/hello")]
async fn hello(user: User) -> Hello {
    Hello {
        answer: format!("hello, {}", user.username),
    }
}

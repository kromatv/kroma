__DB_USE__use kroma::prelude::*;
__SCHEMA__
pub struct __STRUCT__;

impl Module for __STRUCT__ {
    fn routes(&self) -> Router {
        Router::new().route("/hello", get(hello))
    }
__STEPS__}

#[derive(Serialize)]
struct Hello {
    answer: String,
}

async fn hello(user: User) -> Json<Hello> {
    Json(Hello {
        answer: format!("hello, {}", user.username),
    })
}

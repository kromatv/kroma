use kroma::prelude::*;

pub struct __STRUCT__;

impl Module for __STRUCT__ {
    fn routes(&self) -> Routes {
        routes![hello]
    }
}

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

#[cfg(test)]
mod tests;

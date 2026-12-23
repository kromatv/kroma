mod notes;

use kroma::prelude::*;

pub struct __STRUCT__;

impl Module for __STRUCT__ {
    fn schema(&self) -> Migrations {
        kroma::migrations!()
    }

    fn routes(&self) -> Routes {
        routes![notes::list, notes::add, notes::remove]
    }
}

#[cfg(test)]
mod tests;

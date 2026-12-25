//! A file belongs to one library: no folder of a library holds, or sits below,
//! a folder of another.

use kroma_primitives::folders::overlap;

use super::LibraryDef;

/// The library of `defs` that would share files with a library over
/// `folders`: one of its folders holds one of `folders`, or sits below one.
/// `except` is the library being edited, which never shares with itself.
pub fn library_sharing_files<'a>(
    defs: &'a [LibraryDef],
    folders: &[String],
    except: Option<&str>,
) -> Option<&'a LibraryDef> {
    defs.iter()
        .filter(|def| Some(def.id.as_str()) != except)
        .find(|def| def.folders.iter().any(|held| shares(held, folders)))
}

fn shares(held: &str, folders: &[String]) -> bool {
    folders.iter().any(|folder| overlap(held, folder))
}

#[cfg(test)]
mod tests;

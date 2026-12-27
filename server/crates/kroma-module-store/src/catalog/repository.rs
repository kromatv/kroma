//! A Git repository given as a registry: where its host serves the documents
//! that its author publishes on one of its branches.

const DESCRIPTOR: &str = "registry.json";
const BRANCHES: [&str; 3] = ["kroma-registry", "gh-pages", "HEAD"];

#[derive(Clone, Copy)]
enum Forge {
    GitHub,
    GitLab,
    Gitea,
    Bitbucket,
}

const HOSTS: &[(&str, Forge)] = &[
    ("github.com", Forge::GitHub),
    ("www.github.com", Forge::GitHub),
    ("gitlab.com", Forge::GitLab),
    ("codeberg.org", Forge::Gitea),
    ("gitea.com", Forge::Gitea),
    ("bitbucket.org", Forge::Bitbucket),
];

const ANY_HOST: &[Forge] = &[Forge::GitLab, Forge::Gitea];

struct Repository<'a> {
    origin: &'a str,
    path: String,
    forges: Vec<Forge>,
}

/// Whether `address` names a Git repository rather than a registry's own site:
/// any page of one on a host this server knows, or a clone address, which ends
/// in `.git`, on any other.
pub fn is_repository(address: &str) -> bool {
    Repository::at(address).is_some()
}

/// The address the repository at `address` goes by, whatever page of it that
/// is. `None` when it is not a repository.
pub fn repository_address(address: &str) -> Option<String> {
    let repository = Repository::at(address)?;
    let clone = if repository.forges.len() > 1 {
        ".git"
    } else {
        ""
    };
    Some(format!("{}/{}{clone}", repository.origin, repository.path))
}

/// Where the registry of the repository at `address` may be, the first one that
/// answers being it. Empty when `address` is not a repository.
pub(super) fn descriptors(address: &str) -> Vec<String> {
    let Some(repository) = Repository::at(address) else {
        return Vec::new();
    };
    BRANCHES
        .iter()
        .flat_map(|branch| repository.on(branch))
        .collect()
}

impl<'a> Repository<'a> {
    fn at(address: &'a str) -> Option<Self> {
        let page = address.trim().split(['?', '#']).next()?;
        let address = page.trim_end_matches('/');
        let after_scheme = address.find("://")? + "://".len();
        let slash = after_scheme + address[after_scheme..].find('/')?;
        let (origin, path) = address.split_at(slash);
        let host = &origin[after_scheme..];
        let path = path.trim_start_matches('/');
        if names_a_file(path) {
            return None;
        }
        let known = HOSTS
            .iter()
            .find(|(name, _)| host.eq_ignore_ascii_case(name));
        let (path, forges) = match known {
            Some((_, forge)) => (forge.repository(path)?, vec![*forge]),
            None => (path.strip_suffix(".git")?.to_string(), ANY_HOST.to_vec()),
        };
        Some(Self {
            origin,
            path,
            forges,
        })
    }

    fn on(&self, branch: &str) -> Vec<String> {
        let Self { origin, path, .. } = self;
        self.forges
            .iter()
            .map(|forge| match forge {
                Forge::GitHub => {
                    format!("https://raw.githubusercontent.com/{path}/{branch}/{DESCRIPTOR}")
                }
                Forge::GitLab => format!("{origin}/{path}/-/raw/{branch}/{DESCRIPTOR}"),
                Forge::Gitea => format!("{origin}/{path}/raw/branch/{branch}/{DESCRIPTOR}"),
                Forge::Bitbucket => format!("{origin}/{path}/raw/{branch}/{DESCRIPTOR}"),
            })
            .collect()
    }
}

impl Forge {
    fn repository(self, path: &str) -> Option<String> {
        let segments: Vec<&str> = match self {
            Self::GitLab => path.split("/-/").next()?.split('/').collect(),
            _ => path.split('/').take(2).collect(),
        };
        let whole = segments.len() > 1 && segments.iter().all(|segment| !segment.is_empty());
        whole.then(|| segments.join("/").trim_end_matches(".git").to_string())
    }
}

fn names_a_file(path: &str) -> bool {
    path.ends_with(".json") || path.split('/').any(|segment| segment == "raw")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_github_repository_is_read_through_its_raw_files() {
        assert_eq!(
            descriptors("https://github.com/acme/notes"),
            [
                "https://raw.githubusercontent.com/acme/notes/kroma-registry/registry.json",
                "https://raw.githubusercontent.com/acme/notes/gh-pages/registry.json",
                "https://raw.githubusercontent.com/acme/notes/HEAD/registry.json",
            ]
        );
    }

    #[test]
    fn each_host_is_asked_the_way_it_serves_files() {
        let first = [
            "https://gitlab.com/acme/tools/notes",
            "https://codeberg.org/acme/notes",
            "https://gitea.com/acme/notes",
            "https://bitbucket.org/acme/notes",
        ]
        .map(|address| descriptors(address).remove(0));

        assert_eq!(
            first,
            [
                "https://gitlab.com/acme/tools/notes/-/raw/kroma-registry/registry.json",
                "https://codeberg.org/acme/notes/raw/branch/kroma-registry/registry.json",
                "https://gitea.com/acme/notes/raw/branch/kroma-registry/registry.json",
                "https://bitbucket.org/acme/notes/raw/kroma-registry/registry.json",
            ]
        );
    }

    #[test]
    fn any_page_of_a_repository_names_it() {
        let named = [
            "https://github.com/acme/notes",
            "  https://github.com/acme/notes/ ",
            "https://github.com/acme/notes.git",
            "https://www.GitHub.com/acme/notes/tree/main/modules",
            "https://github.com/acme/notes/releases",
        ]
        .map(descriptors);
        let nested = descriptors("https://gitlab.com/acme/tools/notes/-/tree/main");

        assert!(named.iter().all(|found| *found == named[0]));
        assert_eq!(nested, descriptors("https://gitlab.com/acme/tools/notes"));
    }

    #[test]
    fn a_repository_goes_by_one_address() {
        let addresses = [
            "https://github.com/acme/notes/tree/main",
            "https://gitlab.com/acme/tools/notes.git",
            "https://git.acme.example/team/notes.git/",
            "https://modules.kroma.tv",
        ]
        .map(repository_address);

        assert_eq!(
            addresses,
            [
                Some("https://github.com/acme/notes".to_string()),
                Some("https://gitlab.com/acme/tools/notes".to_string()),
                Some("https://git.acme.example/team/notes.git".to_string()),
                None,
            ]
        );
    }

    #[test]
    fn a_clone_address_on_another_host_is_asked_both_ways() {
        let found = descriptors("https://git.acme.example:8443/team/notes.git");

        assert_eq!(found.len(), 6);
        assert_eq!(
            found[..2],
            [
                "https://git.acme.example:8443/team/notes/-/raw/kroma-registry/registry.json",
                "https://git.acme.example:8443/team/notes/raw/branch/kroma-registry/registry.json",
            ]
        );
    }

    #[test]
    fn a_registry_s_own_address_is_not_a_repository() {
        for address in [
            "https://modules.kroma.tv",
            "https://modules.kroma.tv/",
            "https://acme.github.io/notes",
            "https://git.acme.example/team/notes",
            "https://github.com",
            "https://github.com/acme",
            "https://github.com/acme//",
            "https://github.com/acme/notes/raw/main",
            "https://github.com/acme/notes/releases/download/modules/modules.json",
            "https://gitlab.com/acme/notes/-/raw/main/registry.json",
            "github.com/acme/notes",
            "",
        ] {
            assert!(!is_repository(address), "{address}");
            assert!(descriptors(address).is_empty(), "{address}");
        }
    }
}

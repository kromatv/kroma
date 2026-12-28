# Create your own module registry

A registry is the list a KROMA server installs modules from. Any public Git
repository can be one. This guide is for you if you wrote a module and want
other people to install it: at the end you have one address to share, and every
server that adds it lists your modules and their updates. You host nothing.

## Before you begin

- A module that works on your own server. If you have none yet, start with
  [Write your first module](../modules/first-module.md).
- `@kromatv/sdk` 0.1.41 or later in the `package.json` of the module.
- [Git](https://git-scm.com/downloads), and [Bun](https://bun.sh) to run the
  `kroma` command.
- For GitHub: a free account, and the
  [GitHub command line](https://cli.github.com), signed in with `gh auth login`.

## Choose the repository

The registry is a branch named `kroma-registry`, which the `kroma` command
writes for you. It can live in two places:

- **In the repository of the module.** Choose this for one module, or for
  [several modules kept in one repository](#optional-keep-several-modules-in-one-repository).
  They all go to the same registry.
- **In a repository of its own.** Choose this when your modules are in several
  repositories and you want to share one address for all of them.

The repository must be public, because servers read it without an account.

## Create the registry on GitHub

1. If the module is not on GitHub yet, make a public repository of it, from its
   folder:

   ```bash
   git add --all
   git commit --message "First version"
   gh repo create kroma-notes --public --source . --push
   ```

   Replace `kroma-notes` with the name you want.

2. See what will be published. This command writes nothing:

   ```bash
   bun run kroma publish --dry-run
   ```

3. Publish:

   ```bash
   bun run kroma publish
   ```

   KROMA builds the module, signs it, puts it in a release of the repository,
   and writes the registry. The output ends like this:

   ```
   registry: https://github.com/acme/kroma-notes
     add it under Admin > Modules > Registries
     on a KROMA before 0.1.41, add https://raw.githubusercontent.com/acme/kroma-notes/kroma-registry/registry.json instead
     signed with ed25519-11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=
     write that key in your README, so an operator can compare it
   ```

4. Copy the file `~/.config/kroma/signing-key.pem` to a safe place, such as a
   password manager. The first `kroma publish` creates it.

> [!WARNING]
> This file is your signature. Someone who has it can publish a module in your
> name, and a server that installed your module takes updates signed with it
> and no other. Never put it in a repository.

### Optional: keep several modules in one repository

One repository can hold as many modules as you want, each in its own folder.
They share one registry, one key and one version of the SDK, and other people
can add theirs with a pull request.

1. Start the repository, then add a module to it, as many times as you want:

   ```bash
   bunx @kromatv/sdk init kroma-modules
   cd kroma-modules
   bun run kroma create com.acme.notes
   bun run kroma create com.acme.diary
   ```

   Replace the names with yours. Each module is in its own folder,
   `modules/com.acme.notes`.

2. Try one of them on a server:

   ```bash
   bun run kroma dev modules/com.acme.notes
   ```

3. Publish the repository with the steps above, from its main folder.
   `kroma publish` publishes every module, each in a release of its own.

After that, let GitHub publish. The repository has a **Publish** workflow that
publishes only the modules that changed and writes their next version by
itself. See
[Several modules in one repository](../modules/publishing.md#several-modules-in-one-repository).

### Optional: gather several repositories in one registry

1. Create the public repository that will hold the registry:

   ```bash
   gh repo create acme/kroma-modules --public --add-readme
   ```

   Replace `acme` with your GitHub name.

2. In the folder of each module, publish to that repository:

   ```bash
   bun run kroma publish --repo acme/kroma-modules
   ```

   Each run adds its module and keeps the ones already there.

## Create the registry on GitLab, Codeberg, Gitea, Forgejo or Bitbucket

`kroma publish` works with GitHub only. On another host, write the registry to
a folder and push that folder yourself.

1. Find the address your files will have, with the name of your account and of
   your repository in it:

   | Host | Address of the files |
   | --- | --- |
   | GitLab | `https://gitlab.com/acme/kroma-notes/-/raw/kroma-registry` |
   | Codeberg, Gitea, Forgejo | `https://codeberg.org/acme/kroma-notes/raw/branch/kroma-registry` |
   | Bitbucket | `https://bitbucket.org/acme/kroma-notes/raw/kroma-registry` |

2. In the folder of the module, build it and write the registry with that
   address:

   ```bash
   bun run kroma build
   bun run kroma registry --sign --base https://gitlab.com/acme/kroma-notes/-/raw/kroma-registry
   ```

   The first run creates your key, `~/.config/kroma/signing-key.pem`. Keep a
   copy of it in a safe place.

3. Push the folder to the `kroma-registry` branch:

   ```bash
   cd dist/registry
   git init --initial-branch kroma-registry
   git add --all
   git commit --message "Publish the registry"
   git push --force https://gitlab.com/acme/kroma-notes.git kroma-registry
   ```

   Replace the last address with the one you clone your repository from.

This branch holds the newest version only. Repeat steps 2 and 3 for each
version.

## Check that it works

1. In KROMA, open **Server** > **Modules** > **Registries**, and select **Add a
   registry**.

2. Type the address of the repository, and select **Verify**. KROMA shows your
   modules, and **Every module is signed with this key** with your key under
   it. It must be the key the command printed.

3. Select **Add**. Your modules are now in **Discover**.

For a Git host of your own, type the address you clone the repository from,
which ends in `.git`.

## Share it

Write the address and the key in the README of the repository:

```markdown
## Install

In KROMA, open **Server** > **Modules** > **Registries** and add
`https://github.com/acme/kroma-notes`.

KROMA shows the key that signs the modules. It must be:
`ed25519-11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=`
```

Replace both with yours. The key is what tells people the modules come from
you, so publish it somewhere else too, such as your website.

A server older than KROMA 0.1.41 does not read the address of a repository.
Give it the address of the file instead:
`https://raw.githubusercontent.com/acme/kroma-notes/kroma-registry/registry.json`.

## Publish an update

1. In `module.json`, write the next number under `version`.
2. Publish again, with the same command as the first time.

Servers that have the module then offer the update. GitHub can keep handing out
the previous list for five minutes, so give it that long. A version already
published never changes: `kroma publish` refuses it and asks for a new number.

## Optional: publish from GitHub Actions

A module made with `kroma create` has a **Publish** workflow that builds and
publishes it on GitHub. It keeps the key away from the code it builds, and from
pull requests. See
[Publish from GitHub Actions](../modules/publishing.md#publish-from-github-actions).

## Optional: be listed for everyone

Every KROMA server has a **Community** registry that its owner can turn on. To
be in it, open a pull request: see
[List it on modules.kroma.tv](../modules/publishing.md#list-it-on-moduleskromatv).

## Troubleshooting

### This URL can't be read as a catalog

The server found no registry in the repository. Check that:

- the repository is public: open its address in a private browser window;
- it has a branch named `kroma-registry`, with a file named `registry.json`. If
  it does not, `kroma publish` has not run yet, or it stopped on an error;
- the address starts with `https://`.

### Not signed, and this registry's modules must be

KROMA installs only signed modules from a Git repository. `kroma publish` signs
by itself. If you wrote the registry with `kroma registry`, run it again with
`--sign`, and push the folder again.

### Signed with another key than this registry's

The module was signed with a new key, most often because it was published from
another computer. Copy your first `signing-key.pem` to
`~/.config/kroma/signing-key.pem` on that computer, write a new `version`, and
publish again.

If the first key is lost, tell the people who use your registry. They have to
remove the registry, uninstall the module, then add and install them again.

### The version is already released with other content

The code changed and the `version` in `module.json` did not. Write a new
version, and publish again.

## Next steps

- [Everything `kroma publish` does](../modules/publishing.md)
- [How a server reads and checks a registry](../module-registries.md)

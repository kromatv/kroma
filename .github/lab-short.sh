lab() { echo "/admin/lab?name=$1&items=${2:-menu}&at=${3:-bar}"; }
look() {
  say "tab /profile" 1.5
  say "go $2" 2.5
  shot "$1-rest"
  for y in $3; do say "scroll $y" 1.5; shot "$1-$y"; done
}
look page "$(lab Utilisateurs)" "48"
look settings "/settings" "60"
look late "$(lab Demande none page)" "48"
say "mode light" 2
look light-page "$(lab Utilisateurs)" "48"

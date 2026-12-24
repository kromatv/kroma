lab() { echo "/admin/lab?name=$1&items=${2:-menu}&at=${3:-bar}"; }
look() {
  say "tab /profile" 1.5
  say "go $2" 2.5
  for y in $3; do say "scroll $y" 1.5; shot "$1-$y"; done
}
say 'veil {}' 0.6
look page "$(lab Utilisateurs)" "-116 30 48 160"
look pair-long "$(lab 'Notifications et sauvegardes' pair)" "48"
look one-long "$(lab 'Notifications et sauvegardes' one)" "48"
look late "$(lab Demande none page)" "-116 -80 48"
look film "/item/1a9a711873871dd2" "0 330 420"
look settings "/settings" "60"
look console "/admin" "60"
look users "/admin/users" "60"
look genres "/genres" "60"
say "tab /" 2
for y in 0 200; do say "home $y" 1.5; shot "home-$y"; done
say "mode light" 2
look light-page "$(lab Utilisateurs)" "-116 48"
look light-film "/item/1a9a711873871dd2" "420"

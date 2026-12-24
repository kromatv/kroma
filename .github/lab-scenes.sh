quiet before:idle 4
slow 1
film before-push before:go-two
film before-pop before:back
slow 0
quiet after:idle 5
slow 1
film after-push after:go-two
film after-pop after:back
slow 0
quiet before-light:idle 5
slow 1
quiet before-light:go-two 7
film before-light-pop before-light:back
slow 0
quiet after-light:idle 5
slow 1
quiet after-light:go-two 7
film after-light-pop after-light:back
slow 0
quiet after:idle 5
film ours after:ours 3
quiet after:idle
slow 1
film rns-fit after:rns-fit
quiet after:idle 7
film rns-glass after:rns-glass
quiet after:idle 7
film rns-large after:rns-large
quiet after:idle 7
film expo-fit after:expo-fit
quiet after:idle 7
for form in form-fit form-glass form-half form-large modal; do
  film "$form" "after:go-$form"
  quiet after:back 7
  quiet after:idle 1
done
slow 0

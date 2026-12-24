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
film drawer after:drawer 3
quiet after:idle
slow 1
for sheet in fit share typed glass full expo-fit expo-typed; do
  film "$sheet" "after:$sheet" 8
  film "$sheet-close" after:idle 7
done
quiet after:fit 7
film swap after:swap 12
quiet after:idle 7
for form in form-half form-large modal; do
  film "$form" "after:go-$form"
  quiet after:back 7
  quiet after:idle 1
done
slow 0
quiet after-light:idle 5
film light-fit after-light:fit 3
quiet after-light:idle 3
film light-glass after-light:glass 3

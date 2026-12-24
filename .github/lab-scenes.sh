quiet before:idle 4
slow 1
quiet before:go-two 7
film before-pop before:back
quiet after:idle 5
quiet after:go-two 7
film after-pop after:back
slow 0
quiet before-light:idle 5
slow 1
quiet before-light:go-two 7
film before-light-pop before-light:back
quiet after-light:idle 5
quiet after-light:go-two 7
film after-light-pop after-light:back
quiet after:idle 5
for sheet in drawer fit share glass; do
  film "$sheet" "after:$sheet" 7
  film "$sheet-close" after:idle 7
done
quiet after:fit 7
film swap after:swap 12
quiet after:idle 7
slow 0
film typed after:typed 4
film typed-end after:typed-end 4
quiet after:idle 3
quiet after-light:idle 5
for sheet in fit glass typed drawer; do
  film "light-$sheet" "after-light:$sheet" 4
  quiet after-light:idle 3
done

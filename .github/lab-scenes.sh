for scene in raw rail; do
  for ground in dark picture white; do
    quiet "$ground:$scene" 4
    xcrun simctl io "$DEVICE" screenshot "$OUT/$scene-$ground.png"
  done
done

package expo.modules.kromawidgets

internal data class CellSize(val widthDp: Float, val heightDp: Float)

internal val ANDROID_FAMILIES: Map<Family, CellSize> =
  linkedMapOf(
    Family.SMALL to CellSize(130f, 117f),
    Family.MEDIUM to CellSize(276f, 117f),
    Family.LARGE to CellSize(276f, 249f),
  )

internal fun familyFor(widthDp: Float, heightDp: Float, offered: Set<Family>): Family? {
  val candidates = ANDROID_FAMILIES.filterKeys { it in offered }
  val fitting = candidates.entries.lastOrNull { (_, size) -> size.widthDp <= widthDp && size.heightDp <= heightDp }
  return fitting?.key ?: candidates.keys.firstOrNull()
}

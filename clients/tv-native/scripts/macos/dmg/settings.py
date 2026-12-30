import os.path

app = defines["app"]
background = defines["background"]
icon = defines["icon"]

name = os.path.basename(app.rstrip("/"))

format = "ULFO"
files = [app]
symlinks = {"Applications": "/Applications"}
hide_extensions = [name]

window_rect = ((200, 120), (880, 592))
default_view = "icon-view"
icon_size = 112
text_size = 13
icon_locations = {
    name: (136, 262),
    "Applications": (386, 262),
}

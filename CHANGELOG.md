# Changelog

## 0.1.41 (unreleased)

Everything since 0.1.40 (24 December 2026). Each line links the pull requests behind it.

### Player

- On the web, a film starts sooner far from home: it gets ready when its poster is pointed at or its page opens, and in tests the picture came less than 2.5 seconds after Play, where it took 6 ([#1936](https://github.com/kromatv/kroma/pull/1936), [#1937](https://github.com/kromatv/kroma/pull/1937), [#1945](https://github.com/kromatv/kroma/pull/1945), [#1974](https://github.com/kromatv/kroma/pull/1974), [#1976](https://github.com/kromatv/kroma/pull/1976), [#2020](https://github.com/kromatv/kroma/pull/2020), [#2026](https://github.com/kromatv/kroma/pull/2026), [#2029](https://github.com/kromatv/kroma/pull/2029), [#2034](https://github.com/kromatv/kroma/pull/2034), [#2035](https://github.com/kromatv/kroma/pull/2035))
- A film resumed in the middle, or after a jump, starts sooner. A pointer resting on the seek bar gets the film ready from there ([#1883](https://github.com/kromatv/kroma/pull/1883), [#1979](https://github.com/kromatv/kroma/pull/1979), [#2008](https://github.com/kromatv/kroma/pull/2008), [#2040](https://github.com/kromatv/kroma/pull/2040), [#2061](https://github.com/kromatv/kroma/pull/2061))
- On phones and TVs too, a film gets ready while its page is open. It saves up to a second after Play ([#2235](https://github.com/kromatv/kroma/pull/2235), [#2236](https://github.com/kromatv/kroma/pull/2236))
- On a phone or a TV, a film you resume opens at its place. Its first picture used to show for a moment ([#2386](https://github.com/kromatv/kroma/pull/2386), [#2402](https://github.com/kromatv/kroma/pull/2402))
- A film you leave resumes at its place, on every device. Some started over each time and never came in Continue watching ([#2528](https://github.com/kromatv/kroma/pull/2528))
- On the web, the place you reached is kept when you close the page during a film. In Firefox, the film came back up to ten seconds early, or from before your last jump ([#2533](https://github.com/kromatv/kroma/pull/2533))
- On Samsung and LG TVs that cannot read DTS, a film with DTS sound plays. It used to end on "This video will not play" ([#2311](https://github.com/kromatv/kroma/pull/2311))
- On Android TV, an HDR film plays with its real colours. It came out almost black ([#2362](https://github.com/kromatv/kroma/pull/2362))
- On an iPhone and in Safari, a Dolby track keeps its 5.1 sound in a film that also has a DTS one ([#2438](https://github.com/kromatv/kroma/pull/2438))
- A film with no sound at all, such as a time-lapse, plays ([#2448](https://github.com/kromatv/kroma/pull/2448))
- The player's Quality menu offers 1080p and 720p below the picture of the file, for the title you are watching ([#2341](https://github.com/kromatv/kroma/pull/2341))
- A server without a graphics card makes a sharper 1080p or 720p out of a 4K film, with 12 to 26% less data ([#2315](https://github.com/kromatv/kroma/pull/2315))
- On a Samsung TV, Boost makes the sound louder. It did nothing there ([#2341](https://github.com/kromatv/kroma/pull/2341))
- A film keeps going when its direct route to the server is lost ([#1908](https://github.com/kromatv/kroma/pull/1908))
- On a server with ffmpeg 8.0, the one Ubuntu 26.04 installs, a film resumed in the middle starts at once. It used to wait for as long as the part it skips ([#2116](https://github.com/kromatv/kroma/pull/2116))
- A click on the seek bar moves the film without pausing it ([#2039](https://github.com/kromatv/kroma/pull/2039))
- With a mouse, Play now starts the next episode on the first click ([#1952](https://github.com/kromatv/kroma/pull/1952))
- On the web, the next film keeps the volume of the one before ([#1942](https://github.com/kromatv/kroma/pull/1942))
- Two subtitles on screen at the same time are both drawn ([#1943](https://github.com/kromatv/kroma/pull/1943))
- On a phone, the player's Play button stands in the middle of the picture, its buttons all have the same size, and the titles that play next are no longer cut ([#1861](https://github.com/kromatv/kroma/pull/1861), [#1881](https://github.com/kromatv/kroma/pull/1881))

### Casting

- A film with a subtitle plays on a Google Cast TV, which used to stay on the Cast logo ([#2004](https://github.com/kromatv/kroma/pull/2004), [#2046](https://github.com/kromatv/kroma/pull/2046), [#2062](https://github.com/kromatv/kroma/pull/2062))
- Chrome always offers Google Cast, and a TV that is slow or shows no picture gets another try ([#2005](https://github.com/kromatv/kroma/pull/2005), [#2047](https://github.com/kromatv/kroma/pull/2047), [#2253](https://github.com/kromatv/kroma/pull/2253))
- On iPhone, Google's Cast library no longer sends its diagnostics to Google ([#1968](https://github.com/kromatv/kroma/pull/1968))
- A title cast to a Google Cast TV keeps its place with the phone asleep or closed, and an admin sees it on the dashboard and can stop it there ([#2102](https://github.com/kromatv/kroma/pull/2102), [#2110](https://github.com/kromatv/kroma/pull/2110), [#2125](https://github.com/kromatv/kroma/pull/2125))
- A film resumed on a TV from the phone starts there, whatever its place. About one in 75 started on the phone instead ([#2531](https://github.com/kromatv/kroma/pull/2531))

### Home and suggestions

- Beside a film come the rest of its saga, the next part first, then films with the same themes and genres. The film offered at the end of another follows the same order ([#2088](https://github.com/kromatv/kroma/pull/2088), [#2126](https://github.com/kromatv/kroma/pull/2126), [#2127](https://github.com/kromatv/kroma/pull/2127))
- The AI suggestions of a title are chosen among the titles close to it in your library. An answer that cannot be read is asked for once more, and a title that got none is tried again the next day ([#2075](https://github.com/kromatv/kroma/pull/2075), [#2113](https://github.com/kromatv/kroma/pull/2113), [#2320](https://github.com/kromatv/kroma/pull/2320), [#2349](https://github.com/kromatv/kroma/pull/2349))
- Home learns which titles and which rows each person goes on to finish, and follows that only where it does better than the usual order. What it learns stays on the server ([#2089](https://github.com/kromatv/kroma/pull/2089), [#2093](https://github.com/kromatv/kroma/pull/2093), [#2098](https://github.com/kromatv/kroma/pull/2098), [#2121](https://github.com/kromatv/kroma/pull/2121))
- In Admin > Home page, an admin hides the rows nobody wants and puts the others in order. Every account sees it, on every device, and Automatic order brings back the usual order ([#2356](https://github.com/kromatv/kroma/pull/2356))
- Evening rows, weekend rows and the picks of the day follow your own clock, no longer UTC ([#2095](https://github.com/kromatv/kroma/pull/2095))
- A notification can tell you of one title you would like, before the hour you usually sit down to watch. "Titles you might like" turns it off ([#2112](https://github.com/kromatv/kroma/pull/2112))
- When several films arrive at once, the notification names the one that suits you best ([#2101](https://github.com/kromatv/kroma/pull/2101))
- The Christmas, summer and heist rows no longer take in a film for a word that means something else in another language ([#2099](https://github.com/kromatv/kroma/pull/2099))

### Every app

- Share, in a title's More menu, sends a link that opens the film or the series in the KROMA app, whichever server it is on. A room where people watch together has its own link. KROMA learns neither the server nor the title ([#2164](https://github.com/kromatv/kroma/pull/2164), [#2173](https://github.com/kromatv/kroma/pull/2173), [#2187](https://github.com/kromatv/kroma/pull/2187), [#2494](https://github.com/kromatv/kroma/pull/2494))
- A link to a server the phone already knows opens at once, with no question ([#2497](https://github.com/kromatv/kroma/pull/2497))
- An invitation opens the app on a phone that has it, and the account is made there. It used to need a web page ([#2145](https://github.com/kromatv/kroma/pull/2145), [#2177](https://github.com/kromatv/kroma/pull/2177))
- One Genres button opens every genre as a coloured tile, with a picture and its number of titles. It replaces a long row to swipe through ([#2230](https://github.com/kromatv/kroma/pull/2230), [#2238](https://github.com/kromatv/kroma/pull/2238))
- Movies and Series can be narrowed to one library, when you have several of that kind ([#2369](https://github.com/kromatv/kroma/pull/2369))
- Time format, in your settings, writes every time as 8:15 PM or 20:15, on every device you sign in to. Until you choose, it follows your phone or your region ([#2365](https://github.com/kromatv/kroma/pull/2365))
- A title's logo reads on any page. A black one used to vanish on the dark pages, and a white one on the phone's light pages ([#2467](https://github.com/kromatv/kroma/pull/2467), [#2472](https://github.com/kromatv/kroma/pull/2472))
- App icon, in the settings of the phone, Apple TV and Android TV apps, offers 21 icons for KROMA, 14 of them with a Kromie ([#2523](https://github.com/kromatv/kroma/pull/2523), [#2527](https://github.com/kromatv/kroma/pull/2527))
- Watch together shows the people you can invite by their faces, how many are chosen, and what will play ([#2458](https://github.com/kromatv/kroma/pull/2458))
- KROMA opens on a new intro, drawn live instead of played from a video. It plays whole once a day, and lasts a second and a half the other times ([#2123](https://github.com/kromatv/kroma/pull/2123), [#2151](https://github.com/kromatv/kroma/pull/2151), [#2157](https://github.com/kromatv/kroma/pull/2157), [#2340](https://github.com/kromatv/kroma/pull/2340))
- Every screen and every dialog shows how to leave it. On a phone, a sheet slides down to close ([#2228](https://github.com/kromatv/kroma/pull/2228), [#2234](https://github.com/kromatv/kroma/pull/2234))
- Rows of a list have one size on each device ([#2229](https://github.com/kromatv/kroma/pull/2229), [#2231](https://github.com/kromatv/kroma/pull/2231))
- A screen reader says what it used to skip: the title of a page, how many titles a filter holds, how far a title was watched, how a download is going, the name of a subtitle colour ([#2329](https://github.com/kromatv/kroma/pull/2329), [#2338](https://github.com/kromatv/kroma/pull/2338), [#2344](https://github.com/kromatv/kroma/pull/2344), [#2359](https://github.com/kromatv/kroma/pull/2359))

### To try, off until you turn it on

- Admin > Features gives a feature to everyone, to administrators, to the people you choose or to nobody, and every app follows at once. Watch together is on. The ones below are not finished and start off ([#2298](https://github.com/kromatv/kroma/pull/2298))
- New home, on the web, the phone and the TV: it opens on a slideshow of full pictures, and the sections have different shapes, which change from one day to the next ([#2291](https://github.com/kromatv/kroma/pull/2291), [#2299](https://github.com/kromatv/kroma/pull/2299), [#2325](https://github.com/kromatv/kroma/pull/2325), [#2355](https://github.com/kromatv/kroma/pull/2355), [#2381](https://github.com/kromatv/kroma/pull/2381), [#2385](https://github.com/kromatv/kroma/pull/2385), [#2388](https://github.com/kromatv/kroma/pull/2388), [#2397](https://github.com/kromatv/kroma/pull/2397), [#2413](https://github.com/kromatv/kroma/pull/2413), [#2455](https://github.com/kromatv/kroma/pull/2455), [#2463](https://github.com/kromatv/kroma/pull/2463), [#2473](https://github.com/kromatv/kroma/pull/2473), [#2476](https://github.com/kromatv/kroma/pull/2476), [#2529](https://github.com/kromatv/kroma/pull/2529), [#2541](https://github.com/kromatv/kroma/pull/2541), [#2542](https://github.com/kromatv/kroma/pull/2542))
- New film and series pages: a film tells its story, then shows its cast by their faces, what else its director made, and its picture and sound in words. A series shows every season in one list, then its cast ([#2358](https://github.com/kromatv/kroma/pull/2358), [#2382](https://github.com/kromatv/kroma/pull/2382), [#2394](https://github.com/kromatv/kroma/pull/2394), [#2422](https://github.com/kromatv/kroma/pull/2422), [#2456](https://github.com/kromatv/kroma/pull/2456))
- New TV look: OK grows the picture of a title into its page, and a held OK opens the title over the whole screen ([#2326](https://github.com/kromatv/kroma/pull/2326), [#2394](https://github.com/kromatv/kroma/pull/2394))
- Preview clips: about 45 seconds of scenes, cut where nobody speaks, play over the picture of a title, on its page and on the new home. You choose with sound, without, or off, and the server makes them while nobody watches ([#2302](https://github.com/kromatv/kroma/pull/2302), [#2323](https://github.com/kromatv/kroma/pull/2323), [#2335](https://github.com/kromatv/kroma/pull/2335), [#2393](https://github.com/kromatv/kroma/pull/2393), [#2403](https://github.com/kromatv/kroma/pull/2403), [#2432](https://github.com/kromatv/kroma/pull/2432), [#2495](https://github.com/kromatv/kroma/pull/2495), [#2500](https://github.com/kromatv/kroma/pull/2500), [#2511](https://github.com/kromatv/kroma/pull/2511), [#2513](https://github.com/kromatv/kroma/pull/2513), [#2551](https://github.com/kromatv/kroma/pull/2551))
- KV1 video engine: the server plays MKV and MP4 films, makes their downloads and finds the intros and the credits, without starting ffmpeg or with much less of it. Films start sooner and cost it less work. The subtitles of a Blu-ray or a DVD can then be chosen, and a TV that reads Dolby gets 5.1 sound from a DTS or TrueHD film ([#2324](https://github.com/kromatv/kroma/pull/2324), [#2328](https://github.com/kromatv/kroma/pull/2328), [#2336](https://github.com/kromatv/kroma/pull/2336), [#2337](https://github.com/kromatv/kroma/pull/2337), [#2341](https://github.com/kromatv/kroma/pull/2341), [#2374](https://github.com/kromatv/kroma/pull/2374), [#2379](https://github.com/kromatv/kroma/pull/2379), [#2380](https://github.com/kromatv/kroma/pull/2380), [#2390](https://github.com/kromatv/kroma/pull/2390), [#2392](https://github.com/kromatv/kroma/pull/2392), [#2437](https://github.com/kromatv/kroma/pull/2437), [#2441](https://github.com/kromatv/kroma/pull/2441), [#2443](https://github.com/kromatv/kroma/pull/2443), [#2449](https://github.com/kromatv/kroma/pull/2449), [#2522](https://github.com/kromatv/kroma/pull/2522), [#2548](https://github.com/kromatv/kroma/pull/2548), [#2550](https://github.com/kromatv/kroma/pull/2550))
- Light downloads: the server makes a smaller copy of a film while the phone downloads it, with or without a video chip, as small as the phone's connection calls for. It deletes the copy after ([#2357](https://github.com/kromatv/kroma/pull/2357), [#2368](https://github.com/kromatv/kroma/pull/2368), [#2371](https://github.com/kromatv/kroma/pull/2371), [#2424](https://github.com/kromatv/kroma/pull/2424), [#2431](https://github.com/kromatv/kroma/pull/2431), [#2433](https://github.com/kromatv/kroma/pull/2433), [#2434](https://github.com/kromatv/kroma/pull/2434), [#2445](https://github.com/kromatv/kroma/pull/2445), [#2447](https://github.com/kromatv/kroma/pull/2447), [#2461](https://github.com/kromatv/kroma/pull/2461), [#2465](https://github.com/kromatv/kroma/pull/2465), [#2471](https://github.com/kromatv/kroma/pull/2471), [#2474](https://github.com/kromatv/kroma/pull/2474), [#2477](https://github.com/kromatv/kroma/pull/2477), [#2478](https://github.com/kromatv/kroma/pull/2478), [#2479](https://github.com/kromatv/kroma/pull/2479), [#2480](https://github.com/kromatv/kroma/pull/2480), [#2482](https://github.com/kromatv/kroma/pull/2482), [#2485](https://github.com/kromatv/kroma/pull/2485), [#2487](https://github.com/kromatv/kroma/pull/2487), [#2488](https://github.com/kromatv/kroma/pull/2488), [#2490](https://github.com/kromatv/kroma/pull/2490), [#2493](https://github.com/kromatv/kroma/pull/2493), [#2498](https://github.com/kromatv/kroma/pull/2498), [#2501](https://github.com/kromatv/kroma/pull/2501), [#2502](https://github.com/kromatv/kroma/pull/2502), [#2505](https://github.com/kromatv/kroma/pull/2505), [#2506](https://github.com/kromatv/kroma/pull/2506), [#2509](https://github.com/kromatv/kroma/pull/2509), [#2510](https://github.com/kromatv/kroma/pull/2510), [#2518](https://github.com/kromatv/kroma/pull/2518))
- Faster downloads away from home: a phone far from the server downloads a film over four connections at once. On a simulated line with a delay of 0.3 seconds, 191 MB came in 14 seconds instead of 25 ([#2508](https://github.com/kromatv/kroma/pull/2508))

### Television apps

- The app opens on a Samsung or LG TV whatever country the TV is set to. In 0.1.40, the native app opened only for a few, such as the United States and France, and not for Switzerland, the United Kingdom or New Zealand ([#2370](https://github.com/kromatv/kroma/pull/2370))
- On Apple TV, the OK button works in the search: it types the letter and opens the title. In 0.1.40, it did neither ([#2557](https://github.com/kromatv/kroma/pull/2557))
- Every text and every control of the player is drawn at a size read from a sofa ([#1880](https://github.com/kromatv/kroma/pull/1880), [#1896](https://github.com/kromatv/kroma/pull/1896))
- Back returns to the title, the scroll and the filters you left ([#1923](https://github.com/kromatv/kroma/pull/1923))
- A synopsis, a biography, a recap or a What's new list longer than its place is read to its end with the remote ([#2103](https://github.com/kromatv/kroma/pull/2103))
- A profile stays signed in while its server restarts ([#1956](https://github.com/kromatv/kroma/pull/1956))
- Home shows its big picture and Play first, and a page, a title or a film opens at the press. On simulated TVs of 2024, Play was there 3.2 seconds after the start ([#2316](https://github.com/kromatv/kroma/pull/2316), [#2370](https://github.com/kromatv/kroma/pull/2370), [#2383](https://github.com/kromatv/kroma/pull/2383), [#2405](https://github.com/kromatv/kroma/pull/2405), [#2411](https://github.com/kromatv/kroma/pull/2411))
- Movies, Series and long lists open faster, and one press of the remote draws the screen once ([#1925](https://github.com/kromatv/kroma/pull/1925), [#1926](https://github.com/kromatv/kroma/pull/1926), [#1928](https://github.com/kromatv/kroma/pull/1928), [#1962](https://github.com/kromatv/kroma/pull/1962), [#2028](https://github.com/kromatv/kroma/pull/2028), [#2267](https://github.com/kromatv/kroma/pull/2267))
- The place where you leave a film is kept to the second ([#2370](https://github.com/kromatv/kroma/pull/2370))
- The app starts in the language of the TV. It started in English, and so did an account that had not chosen a language ([#2444](https://github.com/kromatv/kroma/pull/2444), [#2446](https://github.com/kromatv/kroma/pull/2446))
- In a title's More menu, Up reaches the trailer, which comes in a moment after the other rows ([#2453](https://github.com/kromatv/kroma/pull/2453))
- The search page offers titles picked for you and the genres of your library before you type a word ([#2524](https://github.com/kromatv/kroma/pull/2524))
- On an LG TV, the app finds the KROMA servers of your network by itself, as on a Samsung. Most people had to type the address ([#2367](https://github.com/kromatv/kroma/pull/2367))
- On Android TV, the remote works after a quick first press on OK. It could stay dead on the first screen until the app was closed ([#2538](https://github.com/kromatv/kroma/pull/2538))
- On an LG TV, the app closes a flaw that a hostile server could use (CVE-2026-115490) ([#2307](https://github.com/kromatv/kroma/pull/2307))
- The clock and the time a film ends at are right as soon as you leave the player. They could be 30 seconds late or more ([#2242](https://github.com/kromatv/kroma/pull/2242))
- A tile that is chosen and in focus has one frame, not two. On Samsung TVs, the texts of a row stand on one line, and a progress ring is no longer always full ([#2243](https://github.com/kromatv/kroma/pull/2243), [#2246](https://github.com/kromatv/kroma/pull/2246), [#2321](https://github.com/kromatv/kroma/pull/2321))
- A button pressed with a pointer sinks a little. It used to turn dark, as if it were switched off ([#1953](https://github.com/kromatv/kroma/pull/1953))
- A row over a picture fades at its ends, where a dark slab used to cover the picture. The web app does the same ([#2105](https://github.com/kromatv/kroma/pull/2105), [#2117](https://github.com/kromatv/kroma/pull/2117))
- The `kroma-tv` installer reaches LG TVs that only offer an old kind of secure connection ([#2274](https://github.com/kromatv/kroma/pull/2274))

### Mobile app

- The Android app opens again: 0.1.40 closed as soon as it was opened ([#2053](https://github.com/kromatv/kroma/pull/2053))
- The app opens on your home without waiting for the server. A title's page and its Play button answer at once, and search shows what it finds at each letter ([#2340](https://github.com/kromatv/kroma/pull/2340), [#2395](https://github.com/kromatv/kroma/pull/2395))
- Automatic downloads: give the phone 5 to 50 GB, and it fetches your next episodes, then your list, on Wi-Fi while the app is open. What you have watched makes room ([#2111](https://github.com/kromatv/kroma/pull/2111))
- On iPhone, the Dynamic Island and the lock screen show the downloads under way with the time left and a pause button, and a remote for the TV you cast to ([#2155](https://github.com/kromatv/kroma/pull/2155), [#2202](https://github.com/kromatv/kroma/pull/2202))
- The Downloads page says how long is left for each title and for all of them, says when the server is still preparing one, and groups episodes by show ([#2119](https://github.com/kromatv/kroma/pull/2119), [#2221](https://github.com/kromatv/kroma/pull/2221))
- Downloads run at full speed over 5G, with the phone locked too, and go on after a lost connection. One could stop after a few megabytes and never end ([#2189](https://github.com/kromatv/kroma/pull/2189), [#2222](https://github.com/kromatv/kroma/pull/2222))
- One press on Download starts it, with no question about its size. Ask which version to download, in Settings, brings the question back, and it says how long each size takes ([#2436](https://github.com/kromatv/kroma/pull/2436), [#2496](https://github.com/kromatv/kroma/pull/2496))
- The sound of a downloaded film stays in step with its picture. It ran a little ahead, and by half a second or more on some dubbed tracks. A download made before keeps the fault until it is made again ([#2430](https://github.com/kromatv/kroma/pull/2430))
- On iPhone, a download that ends while the phone is locked can no longer sign the accounts out or delete what was kept for offline ([#2153](https://github.com/kromatv/kroma/pull/2153))
- On iPhone, each download is one file, listed by its title in the phone's storage settings and in Files, with its poster. The phone's backup leaves it out ([#2174](https://github.com/kromatv/kroma/pull/2174), [#2179](https://github.com/kromatv/kroma/pull/2179), [#2212](https://github.com/kromatv/kroma/pull/2212), [#2220](https://github.com/kromatv/kroma/pull/2220))
- A download keeps its subtitles when two lines are more than 35 minutes apart, and gets the previews of its seek bar as soon as the server has made them ([#2175](https://github.com/kromatv/kroma/pull/2175), [#2185](https://github.com/kromatv/kroma/pull/2185), [#2244](https://github.com/kromatv/kroma/pull/2244))
- On Android phones and Android TV, a sound that fades out no longer slows the app down or closes it ([#2108](https://github.com/kromatv/kroma/pull/2108))
- A phone that cannot draw the H.265 picture of a film gets it in H.264 from the server. It used to say "This file will not open" ([#2536](https://github.com/kromatv/kroma/pull/2536))
- Press and hold the app's icon to resume the last title, search, or open My list or Downloads ([#1895](https://github.com/kromatv/kroma/pull/1895))
- Each downloaded title keeps and shows how far it was watched ([#2042](https://github.com/kromatv/kroma/pull/2042))
- The audio track and the subtitles picked for a film or a series are kept after the app is closed ([#2043](https://github.com/kromatv/kroma/pull/2043))
- With no network, the app says so and leads to the downloads ([#2044](https://github.com/kromatv/kroma/pull/2044))
- When the server does not answer, the app says that this Wi-Fi may be blocking its address, as offices and hotels do, and to try mobile data ([#2343](https://github.com/kromatv/kroma/pull/2343))
- The player no longer turns the screen while the phone's rotation is locked ([#2045](https://github.com/kromatv/kroma/pull/2045))
- Each page has the phone's own top bar, with its name and its buttons ([#1872](https://github.com/kromatv/kroma/pull/1872), [#1902](https://github.com/kromatv/kroma/pull/1902), [#1918](https://github.com/kromatv/kroma/pull/1918), [#1941](https://github.com/kromatv/kroma/pull/1941), [#1954](https://github.com/kromatv/kroma/pull/1954))
- On iPhone, menus open in the system's own sheets, and on iOS 26 and later the active tab is a glass lens ([#1865](https://github.com/kromatv/kroma/pull/1865), [#1910](https://github.com/kromatv/kroma/pull/1910))
- Notifications are rows that say the news first, with what waits for an answer at the top ([#1951](https://github.com/kromatv/kroma/pull/1951))
- Names, tables and forms are no longer cut on a phone, and a form's buttons always sit at its end ([#1869](https://github.com/kromatv/kroma/pull/1869), [#1871](https://github.com/kromatv/kroma/pull/1871), [#1944](https://github.com/kromatv/kroma/pull/1944))
- On a 13-inch iPad held sideways, a series' page has its two columns again. Its buttons lay on each other and its episodes were missing ([#2348](https://github.com/kromatv/kroma/pull/2348))
- On an iPad, a large title keeps the dots and the accents of its first line ([#2553](https://github.com/kromatv/kroma/pull/2553))
- Every error screen has the same design ([#2051](https://github.com/kromatv/kroma/pull/2051))
- An error in a page or behind a button no longer closes the app: the page offers to try again, and the other tabs keep working ([#2466](https://github.com/kromatv/kroma/pull/2466))
- Send crash reports to your server, in Settings, tells your own server what went wrong in the app. It is off until you turn it on ([#2470](https://github.com/kromatv/kroma/pull/2470))
- A Kromie keeps you company on an empty list, on empty Downloads and with no notifications ([#2059](https://github.com/kromatv/kroma/pull/2059), [#2109](https://github.com/kromatv/kroma/pull/2109))
- A Kids profile that changes its language keeps its Kids look ([#2087](https://github.com/kromatv/kroma/pull/2087))
- A server or a profile you no longer use is taken off the phone with a long press. Nothing is deleted on the server ([#2226](https://github.com/kromatv/kroma/pull/2226), [#2241](https://github.com/kromatv/kroma/pull/2241))
- A long press on a server, a profile, a notification or a download opens its menu, the system's own on iPhone, iPad and Mac ([#2232](https://github.com/kromatv/kroma/pull/2232), [#2237](https://github.com/kromatv/kroma/pull/2237), [#2249](https://github.com/kromatv/kroma/pull/2249), [#2250](https://github.com/kromatv/kroma/pull/2250), [#2290](https://github.com/kromatv/kroma/pull/2290), [#2351](https://github.com/kromatv/kroma/pull/2351))
- The clock and the battery stay readable on the sign-in page and with the Kids look ([#2200](https://github.com/kromatv/kroma/pull/2200))
- The iPhone app is about 17 MB smaller, and the Apple TV app about 6 MB ([#2171](https://github.com/kromatv/kroma/pull/2171), [#2172](https://github.com/kromatv/kroma/pull/2172))
- A change between light and dark shows at once, everywhere ([#1864](https://github.com/kromatv/kroma/pull/1864), [#1940](https://github.com/kromatv/kroma/pull/1940))
- The app uses KROMA's own typefaces, and its settings are plain lists ([#1870](https://github.com/kromatv/kroma/pull/1870), [#1874](https://github.com/kromatv/kroma/pull/1874))
- Home draws before the rest of the library is read, and Movies, Series and a title's page answer faster ([#1912](https://github.com/kromatv/kroma/pull/1912), [#1913](https://github.com/kromatv/kroma/pull/1913), [#1914](https://github.com/kromatv/kroma/pull/1914), [#1924](https://github.com/kromatv/kroma/pull/1924), [#1948](https://github.com/kromatv/kroma/pull/1948), [#1959](https://github.com/kromatv/kroma/pull/1959))

### Computer apps

- On Windows, a film shows its picture. In 0.1.40, it played with its sound over a white window ([#2545](https://github.com/kromatv/kroma/pull/2545))
- On Linux and the Steam Deck, a film shows its picture. In 0.1.40, it played with its sound over a black one ([#2530](https://github.com/kromatv/kroma/pull/2530))

### Accounts

- 72 Kromie avatars to pick as a picture. A new account wears one from the start, and an admin changes a Kids profile's ([#1933](https://github.com/kromatv/kroma/pull/1933), [#1958](https://github.com/kromatv/kroma/pull/1958))
- Delete my account erases it from the server. On the web it ends the Security tab, in the mobile app your profile ([#1967](https://github.com/kromatv/kroma/pull/1967), [#2100](https://github.com/kromatv/kroma/pull/2100))
- The first sign-in with Google, or another provider, opens on the new account's picture and name, to keep or change ([#2144](https://github.com/kromatv/kroma/pull/2144))
- The account, About and invitation pages of the web are laid out like the admin area ([#1888](https://github.com/kromatv/kroma/pull/1888))

### Web app

- A page you have opened before shows at once as you last saw it, while the app loads: about 0.3 seconds on a computer and half a second on a phone, where it took 0.8 and 2 ([#2288](https://github.com/kromatv/kroma/pull/2288))
- Far from home, a first visit shows the titles of Home after 1.3 seconds instead of 2. Search, dialogs, the admin area, module pages and a film's page open sooner too ([#2289](https://github.com/kromatv/kroma/pull/2289), [#2297](https://github.com/kromatv/kroma/pull/2297), [#2303](https://github.com/kromatv/kroma/pull/2303), [#2304](https://github.com/kromatv/kroma/pull/2304), [#2308](https://github.com/kromatv/kroma/pull/2308), [#2339](https://github.com/kromatv/kroma/pull/2339))
- The first screen loads 31% less script, and a return visit starts from the browser instead of waiting for the server. The video player is a third lighter ([#1878](https://github.com/kromatv/kroma/pull/1878), [#1934](https://github.com/kromatv/kroma/pull/1934), [#1935](https://github.com/kromatv/kroma/pull/1935), [#2010](https://github.com/kromatv/kroma/pull/2010), [#2277](https://github.com/kromatv/kroma/pull/2277), [#2300](https://github.com/kromatv/kroma/pull/2300), [#2525](https://github.com/kromatv/kroma/pull/2525))
- The sign-in page opens sooner, on a small copy of its picture ([#2023](https://github.com/kromatv/kroma/pull/2023), [#2050](https://github.com/kromatv/kroma/pull/2050), [#2065](https://github.com/kromatv/kroma/pull/2065))
- Play pressed quickly on Home no longer brings up an error ([#2021](https://github.com/kromatv/kroma/pull/2021))
- A tab left open while the server updates goes on as before. The next page it opened used to end on "500 Something went wrong" ([#2361](https://github.com/kromatv/kroma/pull/2361))
- When no server answers, the error page says so instead of blaming the server, and Try again reaches a network that wants you to sign in first ([#2342](https://github.com/kromatv/kroma/pull/2342))
- In a narrow window, every episode shows its whole name and Play has a line of its own ([#2309](https://github.com/kromatv/kroma/pull/2309))
- The large titles of Home are no longer cut at the foot of a letter. In a phone's browser, the details under a poster no longer run into the next one, and no line crosses a title's page under its picture ([#2520](https://github.com/kromatv/kroma/pull/2520), [#2534](https://github.com/kromatv/kroma/pull/2534), [#2539](https://github.com/kromatv/kroma/pull/2539))
- The alphabet no longer covers the sort menu ([#1879](https://github.com/kromatv/kroma/pull/1879))
- Copy buttons work on a server reached over plain http ([#1889](https://github.com/kromatv/kroma/pull/1889))

### Library and metadata

- A Chinese season folder, a codec glued to its sound channels and a film inside a folder with a year are read as they are meant ([#1932](https://github.com/kromatv/kroma/pull/1932))
- Titles with the same themes are found as similar again ([#1983](https://github.com/kromatv/kroma/pull/1983))
- Files deleted or changed during a scan are noticed. They could stay in the library as they were until the next change ([#2537](https://github.com/kromatv/kroma/pull/2537))
- A followed film whose file is gone is searched again, and one that is not out yet no longer reads as Complete ([#2002](https://github.com/kromatv/kroma/pull/2002))
- An episode switched off no longer comes back, by itself or inside a season pack, and one already downloaded can be switched off while its request is open ([#1993](https://github.com/kromatv/kroma/pull/1993), [#1994](https://github.com/kromatv/kroma/pull/1994), [#2092](https://github.com/kromatv/kroma/pull/2092))
- A synopsis is no longer cut after "Dr." ([#1957](https://github.com/kromatv/kroma/pull/1957))
- The artwork dialog offers every picture TMDB has for a title, by language, and shows the logo in place ([#2104](https://github.com/kromatv/kroma/pull/2104))
- A title names its whole crew, writers included, from its .nfo file or from Edit info. One row, Cast and crew, shows everyone ([#2283](https://github.com/kromatv/kroma/pull/2283))
- A series can have a banner over its episodes, and each season its own, from a file in its folder or an upload ([#2301](https://github.com/kromatv/kroma/pull/2301))
- A season also takes its name and its summary from the show's tvshow.nfo, where Kodi writes them ([#2273](https://github.com/kromatv/kroma/pull/2273))
- A genre is named in your language, even when the library is described in another ([#2268](https://github.com/kromatv/kroma/pull/2268))
- The pictures of episodes are sharp. The server fetched them 300 pixels wide, and fetches them again at 1,280 in the first nights after the update ([#2462](https://github.com/kromatv/kroma/pull/2462))
- A library can have a language of its own: everyone reads its names, summaries and posters in it, whatever the language of their app. Language of titles is in the settings of the library, under Admin > Sources ([#2353](https://github.com/kromatv/kroma/pull/2353))
- A library of type Auto or Mixed stays so when its settings are saved. It turned into a library of movies ([#2353](https://github.com/kromatv/kroma/pull/2353))
- Eight languages show in their own words what was still in English ([#1887](https://github.com/kromatv/kroma/pull/1887))

### Remote access and KROMA+

- With KROMA+, apps go straight to the server when the router allows it, with no HTTPS setting and no restart. The relay is the backup ([#1907](https://github.com/kromatv/kroma/pull/1907), [#1909](https://github.com/kromatv/kroma/pull/1909))
- Far from home, a film and the pages opened during it no longer wait for each other ([#1938](https://github.com/kromatv/kroma/pull/1938), [#1949](https://github.com/kromatv/kroma/pull/1949), [#2025](https://github.com/kromatv/kroma/pull/2025))
- A relay that restarts alone no longer leaves its servers out of reach ([#1987](https://github.com/kromatv/kroma/pull/1987))
- The port that Remote access opened on the router stays closed once the module is stopped ([#2223](https://github.com/kromatv/kroma/pull/2223))

### Administration

- Clear disk cache, on the Storage page, keeps profile pictures and the artwork you chose, and leaves the films people are watching. It used to delete the first two, and a film stopped and would not open again ([#1975](https://github.com/kromatv/kroma/pull/1975), [#2544](https://github.com/kromatv/kroma/pull/2544))
- The Storage page opens at once, where it took 25 seconds on a NAS ([#1965](https://github.com/kromatv/kroma/pull/1965))
- A spare model takes over when the chosen AI model does not answer ([#1981](https://github.com/kromatv/kroma/pull/1981), [#2072](https://github.com/kromatv/kroma/pull/2072))
- The file the server makes for a phone's download is deleted once the phone has it. It used to stay for days or weeks ([#2107](https://github.com/kromatv/kroma/pull/2107))
- On Synology and in Docker, an update that does not start gives its place back to the version before, with a database it can open. It works from the next update on ([#2146](https://github.com/kromatv/kroma/pull/2146), [#2154](https://github.com/kromatv/kroma/pull/2154), [#2184](https://github.com/kromatv/kroma/pull/2184), [#2188](https://github.com/kromatv/kroma/pull/2188))
- The backup made before an update holds every module, and the last five are kept. A restore names the modules it left out, and keeps you signed in ([#2191](https://github.com/kromatv/kroma/pull/2191), [#2199](https://github.com/kromatv/kroma/pull/2199))
- A film left on pause holds an automatic update back for half an hour at most ([#2206](https://github.com/kromatv/kroma/pull/2206))
- The server answers as soon as it starts, without waiting for its modules. With 16 modules, a NAS was silent for 4 to 13 seconds, and for minutes after an update ([#2278](https://github.com/kromatv/kroma/pull/2278), [#2280](https://github.com/kromatv/kroma/pull/2280), [#2313](https://github.com/kromatv/kroma/pull/2313))
- After an update, Home is back in about 3 seconds, where it took 11, in a test with disks as slow as a NAS's ([#2312](https://github.com/kromatv/kroma/pull/2312), [#2331](https://github.com/kromatv/kroma/pull/2331), [#2389](https://github.com/kromatv/kroma/pull/2389))
- The server gives back the memory it no longer uses. In a test with 5,420 titles, it held about 300 MB after use, where it held 460 to 500 ([#2334](https://github.com/kromatv/kroma/pull/2334))
- A film left on pause in a browser tab is no longer converted to its end for nobody. The dashboard says why a conversion waits, and which engine makes each one ([#2360](https://github.com/kromatv/kroma/pull/2360), [#2373](https://github.com/kromatv/kroma/pull/2373))
- A server that restarts answers until its jobs and its modules have stopped, where it was silent for 2 to 25 seconds. A film being sent no longer holds it back, and a job it cuts short raises no alert ([#2294](https://github.com/kromatv/kroma/pull/2294), [#2423](https://github.com/kromatv/kroma/pull/2423), [#2427](https://github.com/kromatv/kroma/pull/2427), [#2429](https://github.com/kromatv/kroma/pull/2429), [#2468](https://github.com/kromatv/kroma/pull/2468))
- In Docker, an AMD graphics chip converts films, as an Intel one does. The work fell on the processor before ([#2354](https://github.com/kromatv/kroma/pull/2354))
- To find the intro of a new episode, the server listens to that episode alone, no longer to its whole season. For a twelfth episode it reads 265 MB, where it read 3.2 GB ([#2442](https://github.com/kromatv/kroma/pull/2442))
- Two changes made at the same moment are both saved. One could be lost with "database is locked" ([#2486](https://github.com/kromatv/kroma/pull/2486))
- An update that could not be downloaded is tried again twice before it counts as failed, and an automatic update takes the newest build even when it came out a moment before ([#2245](https://github.com/kromatv/kroma/pull/2245), [#2378](https://github.com/kromatv/kroma/pull/2378))
- SQLite 3.55 repairs a flaw by which a crafted file beside a database could show bytes of the server's memory (RUSTSEC-2026-0459) ([#2285](https://github.com/kromatv/kroma/pull/2285))
- The log says what each download carried, how fast, and how long it waited for the server ([#2227](https://github.com/kromatv/kroma/pull/2227), [#2519](https://github.com/kromatv/kroma/pull/2519))
- A recycle bin inside a library's folder is refused, and a refused setting says why ([#1998](https://github.com/kromatv/kroma/pull/1998))
- The admin area reads the same on a desktop and on a phone: one list per section, and one sentence that explains each task and each setting ([#1873](https://github.com/kromatv/kroma/pull/1873), [#1897](https://github.com/kromatv/kroma/pull/1897), [#1899](https://github.com/kromatv/kroma/pull/1899))
- A setting nobody can edit is copied in one press ([#1886](https://github.com/kromatv/kroma/pull/1886))

### Modules

- The module store reads like an app store: shelves by category, and for each module its pictures, what changed in it, what it may reach, its author and its licence ([#2114](https://github.com/kromatv/kroma/pull/2114), [#2115](https://github.com/kromatv/kroma/pull/2115), [#2118](https://github.com/kromatv/kroma/pull/2118), [#2124](https://github.com/kromatv/kroma/pull/2124))
- The address of a public Git repository can be added as a registry. Its modules must be signed, always with the same key, and KROMA signs its own ([#2137](https://github.com/kromatv/kroma/pull/2137), [#2138](https://github.com/kromatv/kroma/pull/2138), [#2141](https://github.com/kromatv/kroma/pull/2141), [#2163](https://github.com/kromatv/kroma/pull/2163))
- When a module's update does not start, the version before it comes back with its data. An admin can also pick an earlier version, and the module stays on it ([#2148](https://github.com/kromatv/kroma/pull/2148), [#2160](https://github.com/kromatv/kroma/pull/2160))
- A module that fails to start tries again by itself, with no server restart. It no longer fails for starting just as its last run ends ([#2130](https://github.com/kromatv/kroma/pull/2130), [#2322](https://github.com/kromatv/kroma/pull/2322))
- A module keeps answering while its update is prepared. On a NAS, it was away for 2 to 17 seconds ([#2293](https://github.com/kromatv/kroma/pull/2293))
- The module store, the list of modules and the downloads module's page open at once. On a NAS, their slowest visits took 9, 5 and 87 seconds ([#2077](https://github.com/kromatv/kroma/pull/2077), [#2078](https://github.com/kromatv/kroma/pull/2078), [#2152](https://github.com/kromatv/kroma/pull/2152))
- Cleanup, a new module, lists what everyone has finished and removes it once an admin confirms ([#2006](https://github.com/kromatv/kroma/pull/2006))
- Hundreds of trackers of the indexer's catalogue search, sign in and read dates, sizes and seasons as their definition says ([#2003](https://github.com/kromatv/kroma/pull/2003), [#2012](https://github.com/kromatv/kroma/pull/2012), [#2013](https://github.com/kromatv/kroma/pull/2013), [#2014](https://github.com/kromatv/kroma/pull/2014), [#2015](https://github.com/kromatv/kroma/pull/2015), [#2016](https://github.com/kromatv/kroma/pull/2016), [#2017](https://github.com/kromatv/kroma/pull/2017), [#2018](https://github.com/kromatv/kroma/pull/2018), [#2019](https://github.com/kromatv/kroma/pull/2019))
- Emptying the recycle bin only deletes what KROMA put there ([#1997](https://github.com/kromatv/kroma/pull/1997))
- A module sees the first library added to a new server ([#2007](https://github.com/kromatv/kroma/pull/2007))
- Every module page opens in the phone app ([#1992](https://github.com/kromatv/kroma/pull/1992))
- An indexer that never answers is asked once, not three times, and its key stays out of the error it quotes ([#1860](https://github.com/kromatv/kroma/pull/1860), [#1977](https://github.com/kromatv/kroma/pull/1977))
- A module's background work no longer stops after a long call ([#1901](https://github.com/kromatv/kroma/pull/1901))
- The 21 official modules have a repository of their own, [kromatv/modules](https://github.com/kromatv/modules) ([#2314](https://github.com/kromatv/kroma/pull/2314))
- For people who write modules: `kroma upgrade` moves a module to a new SDK and says what changed, `kroma init` starts a repository of several modules, `kroma test --component` runs the tests as a server would, and the icon studio, `kroma icon`, draws an icon from any folder. [What a new SDK breaks](docs/modules/breaking-changes.md) lists what this one takes away ([#2135](https://github.com/kromatv/kroma/pull/2135), [#2147](https://github.com/kromatv/kroma/pull/2147), [#2166](https://github.com/kromatv/kroma/pull/2166), [#2167](https://github.com/kromatv/kroma/pull/2167), [#2168](https://github.com/kromatv/kroma/pull/2168), [#2169](https://github.com/kromatv/kroma/pull/2169), [#2183](https://github.com/kromatv/kroma/pull/2183), [#2197](https://github.com/kromatv/kroma/pull/2197), [#2224](https://github.com/kromatv/kroma/pull/2224), [#2233](https://github.com/kromatv/kroma/pull/2233), [#2239](https://github.com/kromatv/kroma/pull/2239), [#2352](https://github.com/kromatv/kroma/pull/2352))

### Speed

- Pages stay quick while films stream: the database is kept in memory, and the work on a film nobody watches is paused ([#1973](https://github.com/kromatv/kroma/pull/1973), [#1980](https://github.com/kromatv/kroma/pull/1980), [#2022](https://github.com/kromatv/kroma/pull/2022), [#2082](https://github.com/kromatv/kroma/pull/2082), [#2150](https://github.com/kromatv/kroma/pull/2150))
- They stay quick during a download too. On a NAS with 4 GB of memory, a page could wait up to three minutes behind one ([#2318](https://github.com/kromatv/kroma/pull/2318), [#2319](https://github.com/kromatv/kroma/pull/2319))
- Home, the lists, search and the pages of the admin area are kept ready in memory, also while a film plays. A search sends a quarter of what it did ([#2331](https://github.com/kromatv/kroma/pull/2331), [#2333](https://github.com/kromatv/kroma/pull/2333), [#2389](https://github.com/kromatv/kroma/pull/2389), [#2398](https://github.com/kromatv/kroma/pull/2398))
- A download is answered before old ones are deleted ([#2055](https://github.com/kromatv/kroma/pull/2055))
- A subtitle file beside a film is converted before it is chosen ([#1882](https://github.com/kromatv/kroma/pull/1882))
- Pictures, subtitles and the previews of the seek bar are read ahead, so that they no longer wait for a busy disk ([#2083](https://github.com/kromatv/kroma/pull/2083), [#2086](https://github.com/kromatv/kroma/pull/2086), [#2090](https://github.com/kromatv/kroma/pull/2090), [#2091](https://github.com/kromatv/kroma/pull/2091), [#2426](https://github.com/kromatv/kroma/pull/2426), [#2484](https://github.com/kromatv/kroma/pull/2484))
- An app that opens gets its answers sooner. It asks for 30 to 40 things at once, and on a NAS each of them could wait half a second for its turn ([#2483](https://github.com/kromatv/kroma/pull/2483))
- Search, the monitoring list and, for an admin, what was done to each episode of a series answer faster ([#2084](https://github.com/kromatv/kroma/pull/2084), [#2085](https://github.com/kromatv/kroma/pull/2085), [#2514](https://github.com/kromatv/kroma/pull/2514))
- Movies and Series are ready again five seconds after a change to the library. The first to open them used to wait ([#2279](https://github.com/kromatv/kroma/pull/2279))
- For You, on the phone's search page, is ready before it is opened ([#2198](https://github.com/kromatv/kroma/pull/2198))

## 0.1.40 (2026-12-24)

Everything since 0.1.39 (2 December 2026). Each line links the pull requests behind it.

### Watch together

- Up to eight accounts of a server watch one title in step, on the web, the phone and the TV. A pause, a jump or a press on Play made by one is made for everyone ([#1555](https://github.com/kromatv/kroma/pull/1555), [#1559](https://github.com/kromatv/kroma/pull/1559), [#1566](https://github.com/kromatv/kroma/pull/1566), [#1569](https://github.com/kromatv/kroma/pull/1569), [#1577](https://github.com/kromatv/kroma/pull/1577), [#1629](https://github.com/kromatv/kroma/pull/1629))
- It starts from a title's page or from the player, and everyone moves on to the next episode together ([#1568](https://github.com/kromatv/kroma/pull/1568), [#1585](https://github.com/kromatv/kroma/pull/1585), [#1594](https://github.com/kromatv/kroma/pull/1594))
- An invitation arrives as a notification with Join and Not now, and a row on Home keeps every room still open ([#1553](https://github.com/kromatv/kroma/pull/1553), [#1574](https://github.com/kromatv/kroma/pull/1574), [#1644](https://github.com/kromatv/kroma/pull/1644))
- Reactions pop over the picture and messages sit in a panel beside it, on every screen ([#1572](https://github.com/kromatv/kroma/pull/1572), [#1583](https://github.com/kromatv/kroma/pull/1583), [#1595](https://github.com/kromatv/kroma/pull/1595), [#1610](https://github.com/kromatv/kroma/pull/1610), [#1661](https://github.com/kromatv/kroma/pull/1661), [#1675](https://github.com/kromatv/kroma/pull/1675))
- People in a room talk and show their face from a computer or a phone, and a TV plays their voices and faces ([#1590](https://github.com/kromatv/kroma/pull/1590), [#1608](https://github.com/kromatv/kroma/pull/1608), [#1616](https://github.com/kromatv/kroma/pull/1616), [#1632](https://github.com/kromatv/kroma/pull/1632), [#1645](https://github.com/kromatv/kroma/pull/1645), [#1646](https://github.com/kromatv/kroma/pull/1646))
- A room moves to a TV and back. The phone then reacts, writes and talks while the TV plays ([#1665](https://github.com/kromatv/kroma/pull/1665), [#1695](https://github.com/kromatv/kroma/pull/1695), [#1712](https://github.com/kromatv/kroma/pull/1712), [#1714](https://github.com/kromatv/kroma/pull/1714))

### Casting

- One cast button lists KROMA TVs, Google Cast devices and AirPlay screens ([#1522](https://github.com/kromatv/kroma/pull/1522))
- The phone app and Chrome play a title on a Google Cast TV with nothing installed on it ([#1509](https://github.com/kromatv/kroma/pull/1509))
- The iPhone app and Safari play a title on an AirPlay screen ([#1507](https://github.com/kromatv/kroma/pull/1507))

### Titles and recommendations

- Rate, on a title's page and on the web on its poster, says Not for me, Like or Love. Suggestions follow it and stop offering what was turned down ([#1193](https://github.com/kromatv/kroma/pull/1193), [#1195](https://github.com/kromatv/kroma/pull/1195), [#1197](https://github.com/kromatv/kroma/pull/1197), [#1198](https://github.com/kromatv/kroma/pull/1198), [#1199](https://github.com/kromatv/kroma/pull/1199), [#1202](https://github.com/kromatv/kroma/pull/1202), [#1206](https://github.com/kromatv/kroma/pull/1206), [#1218](https://github.com/kromatv/kroma/pull/1218))
- A title's page has one wide Play beside My list, Rate and More, in every app ([#1209](https://github.com/kromatv/kroma/pull/1209), [#1210](https://github.com/kromatv/kroma/pull/1210), [#1211](https://github.com/kromatv/kroma/pull/1211))
- A person's page on the TV and the phone also shows their titles the library does not hold ([#1455](https://github.com/kromatv/kroma/pull/1455), [#1457](https://github.com/kromatv/kroma/pull/1457))
- A filmography puts a person's own work first, leaves out thank-you credits and names the job they held ([#1456](https://github.com/kromatv/kroma/pull/1456), [#1459](https://github.com/kromatv/kroma/pull/1459), [#1460](https://github.com/kromatv/kroma/pull/1460))
- Titles, the spotlight and the season posters stay readable on any artwork ([#1397](https://github.com/kromatv/kroma/pull/1397), [#1413](https://github.com/kromatv/kroma/pull/1413), [#1417](https://github.com/kromatv/kroma/pull/1417), [#1427](https://github.com/kromatv/kroma/pull/1427))
- A title's length reads the same on every screen ([#1439](https://github.com/kromatv/kroma/pull/1439), [#1441](https://github.com/kromatv/kroma/pull/1441), [#1443](https://github.com/kromatv/kroma/pull/1443))
- The titles of every screen are set in Schibsted Grotesk ([#1680](https://github.com/kromatv/kroma/pull/1680))
- A search in Korean or Japanese highlights the letters it found ([#1813](https://github.com/kromatv/kroma/pull/1813))

### Player

- Skip Intro lands on the title sequence, not on the recap or the studio's logo ([#1498](https://github.com/kromatv/kroma/pull/1498))
- An episode's end credits no longer start over a dark scene of the last act ([#1245](https://github.com/kromatv/kroma/pull/1245))
- Phones, and Samsung and LG TVs, that decode AV1 play it as it is, with nothing converted ([#1658](https://github.com/kromatv/kroma/pull/1658))
- A film resumed on a TV keeps the right position ([#1611](https://github.com/kromatv/kroma/pull/1611))
- The 10-second skips work on Samsung TVs from 2017 ([#1573](https://github.com/kromatv/kroma/pull/1573))
- On the web, the volume, the mute and the speed survive a change of audio track ([#1821](https://github.com/kromatv/kroma/pull/1821))
- Opened as a web page in Chrome 142 and later, the TV app starts a film at its beginning ([#1841](https://github.com/kromatv/kroma/pull/1841))
- An episode leads back to its series, and the phone's player offers its download ([#1467](https://github.com/kromatv/kroma/pull/1467))

### Downloads

- An app update on iPhone and iPad no longer deletes the downloads ([#1466](https://github.com/kromatv/kroma/pull/1466))
- A download that needs converting starts while its file is still being made, and an interrupted one resumes ([#1305](https://github.com/kromatv/kroma/pull/1305), [#1306](https://github.com/kromatv/kroma/pull/1306), [#1307](https://github.com/kromatv/kroma/pull/1307), [#1485](https://github.com/kromatv/kroma/pull/1485))
- Only my audio language leaves the other dubs out of a download ([#1308](https://github.com/kromatv/kroma/pull/1308), [#1309](https://github.com/kromatv/kroma/pull/1309))
- On a phone that plays AV1, a smaller version is offered: the server makes it while nobody watches ([#1660](https://github.com/kromatv/kroma/pull/1660), [#1669](https://github.com/kromatv/kroma/pull/1669), [#1676](https://github.com/kromatv/kroma/pull/1676), [#1691](https://github.com/kromatv/kroma/pull/1691))
- Downloads already watched go in one press, or by asking Siri ([#1511](https://github.com/kromatv/kroma/pull/1511))
- The queue keeps moving with the app in the background, and a download stopped by closing the app resumes by itself ([#1495](https://github.com/kromatv/kroma/pull/1495), [#1496](https://github.com/kromatv/kroma/pull/1496))
- On a Synology NAS, a downloaded film keeps its subtitles ([#1681](https://github.com/kromatv/kroma/pull/1681))
- On a phone shared by several accounts, each sees and removes only its own downloads ([#1286](https://github.com/kromatv/kroma/pull/1286))
- A downloaded title shows its subtitles in picture-in-picture ([#1497](https://github.com/kromatv/kroma/pull/1497))

### Mobile app

- The app works with no network: it keeps the catalogue, the posters and the pages it has seen, searches them, and lets you switch profile ([#1239](https://github.com/kromatv/kroma/pull/1239), [#1488](https://github.com/kromatv/kroma/pull/1488), [#1489](https://github.com/kromatv/kroma/pull/1489), [#1499](https://github.com/kromatv/kroma/pull/1499), [#1503](https://github.com/kromatv/kroma/pull/1503), [#1514](https://github.com/kromatv/kroma/pull/1514))
- The server's whole admin area is in the app: dashboard, users, libraries, tasks, logs, settings, modules and their pages ([#1322](https://github.com/kromatv/kroma/pull/1322), [#1323](https://github.com/kromatv/kroma/pull/1323), [#1324](https://github.com/kromatv/kroma/pull/1324), [#1325](https://github.com/kromatv/kroma/pull/1325), [#1328](https://github.com/kromatv/kroma/pull/1328), [#1329](https://github.com/kromatv/kroma/pull/1329), [#1330](https://github.com/kromatv/kroma/pull/1330), [#1331](https://github.com/kromatv/kroma/pull/1331), [#1332](https://github.com/kromatv/kroma/pull/1332), [#1333](https://github.com/kromatv/kroma/pull/1333), [#1334](https://github.com/kromatv/kroma/pull/1334), [#1335](https://github.com/kromatv/kroma/pull/1335), [#1336](https://github.com/kromatv/kroma/pull/1336), [#1338](https://github.com/kromatv/kroma/pull/1338), [#1340](https://github.com/kromatv/kroma/pull/1340), [#1346](https://github.com/kromatv/kroma/pull/1346), [#1347](https://github.com/kromatv/kroma/pull/1347), [#1348](https://github.com/kromatv/kroma/pull/1348), [#1349](https://github.com/kromatv/kroma/pull/1349), [#1350](https://github.com/kromatv/kroma/pull/1350), [#1352](https://github.com/kromatv/kroma/pull/1352), [#1360](https://github.com/kromatv/kroma/pull/1360), [#1382](https://github.com/kromatv/kroma/pull/1382))
- Home Screen widgets, starting with Continue watching ([#1505](https://github.com/kromatv/kroma/pull/1505), [#1508](https://github.com/kromatv/kroma/pull/1508))
- On iPhone and iPad, Spotlight finds a title by its name and poster, and Siri opens or plays it ([#1502](https://github.com/kromatv/kroma/pull/1502), [#1524](https://github.com/kromatv/kroma/pull/1524), [#1530](https://github.com/kromatv/kroma/pull/1530), [#1701](https://github.com/kromatv/kroma/pull/1701))
- Press and hold a title for Play, My list or Mark as watched ([#1533](https://github.com/kromatv/kroma/pull/1533), [#1593](https://github.com/kromatv/kroma/pull/1593))
- On a tablet or a Mac, a sidebar replaces the tab bar, and the admin area shows its menu beside the page ([#1354](https://github.com/kromatv/kroma/pull/1354), [#1356](https://github.com/kromatv/kroma/pull/1356), [#1523](https://github.com/kromatv/kroma/pull/1523))
- On a Mac, the app is drawn at the Mac's own size, and Esc closes what is open ([#1534](https://github.com/kromatv/kroma/pull/1534), [#1678](https://github.com/kromatv/kroma/pull/1678))
- On a half-open iPhone Duo, the player splits at the fold, and the tab bar stands beside the system's ([#1542](https://github.com/kromatv/kroma/pull/1542), [#1556](https://github.com/kromatv/kroma/pull/1556), [#1557](https://github.com/kromatv/kroma/pull/1557))
- On iOS 26 and later, bars, menus and floating buttons are Liquid Glass ([#1493](https://github.com/kromatv/kroma/pull/1493), [#1515](https://github.com/kromatv/kroma/pull/1515), [#1745](https://github.com/kromatv/kroma/pull/1745))
- Text follows the size set on the phone, and every button answers across 44 points ([#1492](https://github.com/kromatv/kroma/pull/1492), [#1504](https://github.com/kromatv/kroma/pull/1504))
- Settings can clear the image cache and the downloads of signed-out accounts ([#1510](https://github.com/kromatv/kroma/pull/1510))
- Opening a dialog over the sideways player no longer closes the iPhone app ([#1598](https://github.com/kromatv/kroma/pull/1598))
- A screen that is empty or could not be read says so in one design, keeps its way back and offers to try again ([#1389](https://github.com/kromatv/kroma/pull/1389), [#1447](https://github.com/kromatv/kroma/pull/1447), [#1451](https://github.com/kromatv/kroma/pull/1451), [#1452](https://github.com/kromatv/kroma/pull/1452), [#1453](https://github.com/kromatv/kroma/pull/1453), [#1454](https://github.com/kromatv/kroma/pull/1454), [#1478](https://github.com/kromatv/kroma/pull/1478))
- A list or a sheet stays clear of the phone's own bars and of the keyboard ([#1342](https://github.com/kromatv/kroma/pull/1342), [#1365](https://github.com/kromatv/kroma/pull/1365), [#1420](https://github.com/kromatv/kroma/pull/1420), [#1475](https://github.com/kromatv/kroma/pull/1475))

### Television apps

- Samsung TVs from 2017 to 2019 and LG TVs from 2018 and 2019 start again instead of showing a black screen ([#1545](https://github.com/kromatv/kroma/pull/1545))
- Back on Home or on the profile picker leaves the app on Android TV and Apple TV ([#1298](https://github.com/kromatv/kroma/pull/1298))
- On a Samsung TV, the clock and the subtitles no longer lose their last word ([#1668](https://github.com/kromatv/kroma/pull/1668))
- An urgent notification shows on the TV as a prompt with its buttons ([#1564](https://github.com/kromatv/kroma/pull/1564))
- One unanswered check of the server no longer reloads the catalogue ([#1248](https://github.com/kromatv/kroma/pull/1248))
- An episode is never offered as S0E0 ([#1711](https://github.com/kromatv/kroma/pull/1711))

### Web app

- The app and the admin area share one sidebar that folds to its icons, and every admin page is in sight ([#1208](https://github.com/kromatv/kroma/pull/1208), [#1223](https://github.com/kromatv/kroma/pull/1223), [#1247](https://github.com/kromatv/kroma/pull/1247))
- On a phone, the filters take two lines, posters come three to a row, and one tap opens a title ([#1227](https://github.com/kromatv/kroma/pull/1227), [#1415](https://github.com/kromatv/kroma/pull/1415), [#1419](https://github.com/kromatv/kroma/pull/1419), [#1422](https://github.com/kromatv/kroma/pull/1422))
- The title page lines up its poster, its facts and a show's episodes at every width ([#1414](https://github.com/kromatv/kroma/pull/1414), [#1421](https://github.com/kromatv/kroma/pull/1421), [#1432](https://github.com/kromatv/kroma/pull/1432), [#1437](https://github.com/kromatv/kroma/pull/1437), [#1464](https://github.com/kromatv/kroma/pull/1464))
- A chosen theme is remembered ([#1852](https://github.com/kromatv/kroma/pull/1852))
- Forms say what the server refused, and why ([#1672](https://github.com/kromatv/kroma/pull/1672), [#1721](https://github.com/kromatv/kroma/pull/1721), [#1725](https://github.com/kromatv/kroma/pull/1725), [#1848](https://github.com/kromatv/kroma/pull/1848))

### Notifications

- A notification has buttons that work everywhere, from a phone's lock screen to the web: approve, deny, join or watch ([#1553](https://github.com/kromatv/kroma/pull/1553), [#1558](https://github.com/kromatv/kroma/pull/1558), [#1561](https://github.com/kromatv/kroma/pull/1561), [#1562](https://github.com/kromatv/kroma/pull/1562), [#1600](https://github.com/kromatv/kroma/pull/1600))
- An iPhone banner shows the poster ([#1601](https://github.com/kromatv/kroma/pull/1601))
- Notifications travel sealed: the relay, Apple and Google carry text they cannot read ([#1603](https://github.com/kromatv/kroma/pull/1603), [#1606](https://github.com/kromatv/kroma/pull/1606), [#1609](https://github.com/kromatv/kroma/pull/1609))
- A new title is announced only to the accounts that may see it, Kids profiles included ([#1263](https://github.com/kromatv/kroma/pull/1263))
- A tapped notification opens the screen it is about ([#1527](https://github.com/kromatv/kroma/pull/1527), [#1528](https://github.com/kromatv/kroma/pull/1528))

### Library and metadata

- Every season has its own name and summary, from its season.nfo, from TMDB or written by hand ([#1369](https://github.com/kromatv/kroma/pull/1369))
- Edit info also sets a title's runtime, countries, original language and free tags ([#1339](https://github.com/kromatv/kroma/pull/1339), [#1481](https://github.com/kromatv/kroma/pull/1481))
- A film or an episode with no picture beside it takes the one stored in its MKV or MP4 ([#1359](https://github.com/kromatv/kroma/pull/1359))
- A film or an episode named in Cyrillic, Greek, Japanese or any other script is read as it is written ([#1844](https://github.com/kromatv/kroma/pull/1844))
- When the AI model gives no usable answer, the last curated collections stay ([#1242](https://github.com/kromatv/kroma/pull/1242), [#1476](https://github.com/kromatv/kroma/pull/1476))

### Remote access and KROMA+

- KROMA+ gives a server an address its people reach from anywhere, through a relay that cannot read what passes. Remote access buys, reads and moves the licence ([#1620](https://github.com/kromatv/kroma/pull/1620), [#1649](https://github.com/kromatv/kroma/pull/1649), [#1667](https://github.com/kromatv/kroma/pull/1667), [#1759](https://github.com/kromatv/kroma/pull/1759), [#1809](https://github.com/kromatv/kroma/pull/1809), [#1836](https://github.com/kromatv/kroma/pull/1836))
- The owner picks the server's name and the place of its relay, or attaches a domain of their own ([#1760](https://github.com/kromatv/kroma/pull/1760), [#1765](https://github.com/kromatv/kroma/pull/1765), [#1771](https://github.com/kromatv/kroma/pull/1771), [#1773](https://github.com/kromatv/kroma/pull/1773), [#1805](https://github.com/kromatv/kroma/pull/1805))
- Direct connection opens a port on the router over UPnP, with a trusted certificate, and comes back after the router restarts ([#1607](https://github.com/kromatv/kroma/pull/1607), [#1613](https://github.com/kromatv/kroma/pull/1613), [#1651](https://github.com/kromatv/kroma/pull/1651))
- The Cloudflare tunnel moves twice as fast for half the processor time. Only a server that already has one still sees it ([#1513](https://github.com/kromatv/kroma/pull/1513), [#1843](https://github.com/kromatv/kroma/pull/1843))

### Administration

- After an update, a module that asks for more than was accepted waits for the owner's review, which lists what it adds ([#1274](https://github.com/kromatv/kroma/pull/1274), [#1276](https://github.com/kromatv/kroma/pull/1276))
- Every setting reads on one line, and on a phone the tables become lists ([#1345](https://github.com/kromatv/kroma/pull/1345), [#1353](https://github.com/kromatv/kroma/pull/1353), [#1355](https://github.com/kromatv/kroma/pull/1355), [#1361](https://github.com/kromatv/kroma/pull/1361), [#1379](https://github.com/kromatv/kroma/pull/1379), [#1391](https://github.com/kromatv/kroma/pull/1391))
- Countries, languages, schedules and rights are written in words, not in codes ([#1327](https://github.com/kromatv/kroma/pull/1327), [#1344](https://github.com/kromatv/kroma/pull/1344), [#1380](https://github.com/kromatv/kroma/pull/1380), [#1390](https://github.com/kromatv/kroma/pull/1390), [#1706](https://github.com/kromatv/kroma/pull/1706))
- A page that cannot be read says why, instead of looking empty ([#1718](https://github.com/kromatv/kroma/pull/1718), [#1724](https://github.com/kromatv/kroma/pull/1724))
- The performance export says what holds the server's memory, minute by minute, and what the disks did beside a slow request ([#1255](https://github.com/kromatv/kroma/pull/1255), [#1302](https://github.com/kromatv/kroma/pull/1302), [#1769](https://github.com/kromatv/kroma/pull/1769))
- A module that no registry offers any more is flagged ([#1663](https://github.com/kromatv/kroma/pull/1663))
- About lists the server's own open source packages again ([#1192](https://github.com/kromatv/kroma/pull/1192), [#1203](https://github.com/kromatv/kroma/pull/1203))
- The Mac app needs a Mac with Apple silicon ([#1370](https://github.com/kromatv/kroma/pull/1370))

### Modules

- A module can add an action to a title's menu, a row to Home and a place on another module's page. Places, in Admin > Modules, shows, hides and orders them ([#1205](https://github.com/kromatv/kroma/pull/1205), [#1212](https://github.com/kromatv/kroma/pull/1212), [#1215](https://github.com/kromatv/kroma/pull/1215), [#1216](https://github.com/kromatv/kroma/pull/1216), [#1217](https://github.com/kromatv/kroma/pull/1217), [#1219](https://github.com/kromatv/kroma/pull/1219), [#1221](https://github.com/kromatv/kroma/pull/1221), [#1222](https://github.com/kromatv/kroma/pull/1222))
- Every module has its name and description in every language ([#1392](https://github.com/kromatv/kroma/pull/1392))
- Lights: the lights of the room dim as a title plays. Each account has its own rooms, on a Hue bridge, Home Assistant, MQTT or a webhook, even in another home through its TV ([#1233](https://github.com/kromatv/kroma/pull/1233), [#1235](https://github.com/kromatv/kroma/pull/1235), [#1237](https://github.com/kromatv/kroma/pull/1237), [#1256](https://github.com/kromatv/kroma/pull/1256), [#1290](https://github.com/kromatv/kroma/pull/1290), [#1316](https://github.com/kromatv/kroma/pull/1316), [#1318](https://github.com/kromatv/kroma/pull/1318))
- Torrents slow down while a title plays or while someone browses, and leave the disks to the server after a start ([#1252](https://github.com/kromatv/kroma/pull/1252), [#1537](https://github.com/kromatv/kroma/pull/1537), [#1839](https://github.com/kromatv/kroma/pull/1839))
- Magnets find their peers behind the VPN, and uTP can be turned on without it ([#1468](https://github.com/kromatv/kroma/pull/1468), [#1480](https://github.com/kromatv/kroma/pull/1480))
- A release that spans several episodes is grabbed once and imported whole, and an episode in two files keeps both ([#1519](https://github.com/kromatv/kroma/pull/1519), [#1674](https://github.com/kromatv/kroma/pull/1674))
- A search no longer takes another title that shares a few words ([#1539](https://github.com/kromatv/kroma/pull/1539))
- A download client that drops a download for a moment, or names another folder, no longer makes it fail ([#1783](https://github.com/kromatv/kroma/pull/1783), [#1785](https://github.com/kromatv/kroma/pull/1785))
- Another indexer engine can be added as a module ([#1484](https://github.com/kromatv/kroma/pull/1484))
- For module authors, `kroma create` starts from a sample with tests, `kroma dev` says where the page opens, and settings, jobs and events are tested in one line each. The movie API names a film's TMDB collection ([#1220](https://github.com/kromatv/kroma/pull/1220), [#1811](https://github.com/kromatv/kroma/pull/1811), [#1819](https://github.com/kromatv/kroma/pull/1819), [#1825](https://github.com/kromatv/kroma/pull/1825))

### Speed

- Home, Movies and Series are built before they are opened, in the language of each viewer ([#1371](https://github.com/kromatv/kroma/pull/1371), [#1372](https://github.com/kromatv/kroma/pull/1372), [#1491](https://github.com/kromatv/kroma/pull/1491), [#1518](https://github.com/kromatv/kroma/pull/1518), [#1520](https://github.com/kromatv/kroma/pull/1520), [#1526](https://github.com/kromatv/kroma/pull/1526), [#1588](https://github.com/kromatv/kroma/pull/1588), [#1643](https://github.com/kromatv/kroma/pull/1643))
- A title's page answers from what TMDB already said, and a person's page asks once ([#1547](https://github.com/kromatv/kroma/pull/1547), [#1570](https://github.com/kromatv/kroma/pull/1570), [#1770](https://github.com/kromatv/kroma/pull/1770))
- Converting a film's sound for a browser takes half the processor time ([#1486](https://github.com/kromatv/kroma/pull/1486))
- Background analysis waits while someone browses, not only while a title plays ([#1544](https://github.com/kromatv/kroma/pull/1544))
- The first pages after a start or a quiet hour answer sooner ([#1313](https://github.com/kromatv/kroma/pull/1313), [#1728](https://github.com/kromatv/kroma/pull/1728), [#1854](https://github.com/kromatv/kroma/pull/1854))
- The Vector module holds 210 MB less memory ([#1294](https://github.com/kromatv/kroma/pull/1294))
- The alphabet beside the grid no longer slows the scroll ([#1525](https://github.com/kromatv/kroma/pull/1525))

### Security

- A full audit's findings are fixed: each account reaches only what it may see, guesses at a PIN or a password are counted, and what an anonymous caller can start is bounded ([#1261](https://github.com/kromatv/kroma/pull/1261), [#1262](https://github.com/kromatv/kroma/pull/1262), [#1265](https://github.com/kromatv/kroma/pull/1265), [#1266](https://github.com/kromatv/kroma/pull/1266), [#1267](https://github.com/kromatv/kroma/pull/1267), [#1270](https://github.com/kromatv/kroma/pull/1270), [#1271](https://github.com/kromatv/kroma/pull/1271), [#1272](https://github.com/kromatv/kroma/pull/1272), [#1273](https://github.com/kromatv/kroma/pull/1273), [#1283](https://github.com/kromatv/kroma/pull/1283), [#1284](https://github.com/kromatv/kroma/pull/1284), [#1285](https://github.com/kromatv/kroma/pull/1285), [#1291](https://github.com/kromatv/kroma/pull/1291))
- A Quick Connect link waits for a press on Authorize ([#1264](https://github.com/kromatv/kroma/pull/1264))
- A module reaches only the peers, addresses and files it declares ([#1275](https://github.com/kromatv/kroma/pull/1275), [#1277](https://github.com/kromatv/kroma/pull/1277), [#1278](https://github.com/kromatv/kroma/pull/1278), [#1279](https://github.com/kromatv/kroma/pull/1279), [#1280](https://github.com/kromatv/kroma/pull/1280), [#1281](https://github.com/kromatv/kroma/pull/1281), [#1293](https://github.com/kromatv/kroma/pull/1293))
- A late answer can no longer sign in the wrong profile, and signing out ends the session on the server ([#1699](https://github.com/kromatv/kroma/pull/1699), [#1707](https://github.com/kromatv/kroma/pull/1707), [#1717](https://github.com/kromatv/kroma/pull/1717))
- HTTPS connections agree on their key in a way a quantum computer cannot undo ([#1243](https://github.com/kromatv/kroma/pull/1243))
- Dependencies updated to close published advisories, wasmtime among them ([#1191](https://github.com/kromatv/kroma/pull/1191), [#1240](https://github.com/kromatv/kroma/pull/1240), [#1299](https://github.com/kromatv/kroma/pull/1299), [#1311](https://github.com/kromatv/kroma/pull/1311), [#1320](https://github.com/kromatv/kroma/pull/1320), [#1477](https://github.com/kromatv/kroma/pull/1477), [#1490](https://github.com/kromatv/kroma/pull/1490), [#1775](https://github.com/kromatv/kroma/pull/1775))

## 0.1.39 (2026-12-02)

Everything since 0.1.38 (14 August 2026). Each line links the pull requests behind it.

### Home and discovery

- The home is built for each profile from what it watched, finished and saved: For you, Because you watched, the genres and people a viewer leans to, acclaimed films, quick watches and watch again. Each pick says why it is there ([#705](https://github.com/kromatv/kroma/pull/705), [#1131](https://github.com/kromatv/kroma/pull/1131))
- Trending is a numbered top ten that mixes what the household plays with TMDB's weekly ranking, and its two-digit ranks overlap ([#705](https://github.com/kromatv/kroma/pull/705), [#1100](https://github.com/kromatv/kroma/pull/1100), [#1101](https://github.com/kromatv/kroma/pull/1101), [#1140](https://github.com/kromatv/kroma/pull/1140))
- A spotlight band presents one title, or one collection across the page, readable on any artwork, with the title's logo over its still ([#1109](https://github.com/kromatv/kroma/pull/1109), [#1112](https://github.com/kromatv/kroma/pull/1112), [#1114](https://github.com/kromatv/kroma/pull/1114))
- The same title never shows twice on the home, and the home fills in while a scan is still running ([#180](https://github.com/kromatv/kroma/pull/180), [#765](https://github.com/kromatv/kroma/pull/765), [#801](https://github.com/kromatv/kroma/pull/801))
- Search reads the query: a year, the word for film or show, a season and an episode, numbers written as words or Roman numerals. A name also finds the person ([#705](https://github.com/kromatv/kroma/pull/705))
- Searching for a show returns the show, not its list of seasons ([#58](https://github.com/kromatv/kroma/pull/58))
- On the web, a search narrows to the library or to what can be requested ([#1078](https://github.com/kromatv/kroma/pull/1078))
- The Films and Series pages filter by audio and subtitle language on the web, the TV and the phone, counting subtitle files beside a video and downloaded ones ([#945](https://github.com/kromatv/kroma/pull/945), [#947](https://github.com/kromatv/kroma/pull/947), [#955](https://github.com/kromatv/kroma/pull/955), [#956](https://github.com/kromatv/kroma/pull/956), [#958](https://github.com/kromatv/kroma/pull/958), [#964](https://github.com/kromatv/kroma/pull/964))
- The trending pages show sixty titles a page, each once, with numbered pages ([#920](https://github.com/kromatv/kroma/pull/920))
- A member can add a title that is not in the library yet to My list ([#580](https://github.com/kromatv/kroma/pull/580))
- A title outside the library shows its studios and age rating, and its English overview when TMDB has none in the reader's language ([#1062](https://github.com/kromatv/kroma/pull/1062))
- Cards gather their actions in one menu, and My list replaces Watch later ([#147](https://github.com/kromatv/kroma/pull/147))
- A row comes to rest with a whole tile at its start after a swipe, a sideways wheel or a paging arrow, on the web, the desktop and the phone ([#1128](https://github.com/kromatv/kroma/pull/1128))
- On the web, the Films and Series grids break up with sections picked for the viewer: a title, a collection, or a row such as an actor or a decade. No title moves ([#1143](https://github.com/kromatv/kroma/pull/1143))

### Player

- A film's chapters cut the seek bar and are named while you scrub. On the web and TVs, Chapters in the player settings lists them to jump to ([#1083](https://github.com/kromatv/kroma/pull/1083), [#1126](https://github.com/kromatv/kroma/pull/1126))
- Intros are found after a cold open, and end credits are read from the picture ([#1094](https://github.com/kromatv/kroma/pull/1094), [#1126](https://github.com/kromatv/kroma/pull/1126))
- On the web, a soft light in the film's colours fills the black space around a picture that does not fill the window. Ambient light in the player settings sets how strong it is, or turns it off ([#1185](https://github.com/kromatv/kroma/pull/1185))
- When a film ends, the player suggests the closest title with Play and Home, and starts nothing on its own ([#179](https://github.com/kromatv/kroma/pull/179))
- Trailer plays a title's trailer in the KROMA player: dubbed in your language, else subtitled, else in the original. It needs the Trailers module ([#602](https://github.com/kromatv/kroma/pull/602))
- Arrow keys seek ten seconds with a flash, the volume goes up to 200%, and buffering spins a ring ([#266](https://github.com/kromatv/kroma/pull/266))
- The pointer leaves with the controls, and the picture fills the screen instead of sitting at the top ([#117](https://github.com/kromatv/kroma/pull/117), [#182](https://github.com/kromatv/kroma/pull/182))
- Subtitle files kept beside a film are offered as tracks ([#281](https://github.com/kromatv/kroma/pull/281))
- When playback has to compromise or is refused, the player says so and says why ([#216](https://github.com/kromatv/kroma/pull/216), [#243](https://github.com/kromatv/kroma/pull/243))

### Profiles, accounts and Kids

- Kids profiles: an admin creates one for an age band in Admin > Users. It sees only titles for that age and the titles allowed for it, wears the KROMA Kids look, opens from the profile picker of any signed-in device, and leaves only by switching profile ([#888](https://github.com/kromatv/kroma/pull/888), [#912](https://github.com/kromatv/kroma/pull/912), [#913](https://github.com/kromatv/kroma/pull/913), [#918](https://github.com/kromatv/kroma/pull/918))
- A new Kids profile offers every adult a PIN for their own profile ([#888](https://github.com/kromatv/kroma/pull/888))
- An admin blocks or allows a single title for one profile ([#888](https://github.com/kromatv/kroma/pull/888))
- A title keeps every country's age rating, and a profile reads the ratings of its household's country ([#877](https://github.com/kromatv/kroma/pull/877), [#886](https://github.com/kromatv/kroma/pull/886), [#917](https://github.com/kromatv/kroma/pull/917))
- An account can wait on an invitation, sent by mail from the setup or from Users ([#770](https://github.com/kromatv/kroma/pull/770), [#862](https://github.com/kromatv/kroma/pull/862), [#880](https://github.com/kromatv/kroma/pull/880))
- People can sign in through an OpenID Connect provider an admin adds ([#657](https://github.com/kromatv/kroma/pull/657))
- A security key enrolled as a passkey signs in ([#280](https://github.com/kromatv/kroma/pull/280))
- A forgotten password is reset by a link, and an email address is verified by mail ([#186](https://github.com/kromatv/kroma/pull/186))
- A member finds and plays only the libraries they were granted ([#221](https://github.com/kromatv/kroma/pull/221))
- The account page is rebuilt around five sections, and the command menu changes every preference, the language first ([#686](https://github.com/kromatv/kroma/pull/686), [#1057](https://github.com/kromatv/kroma/pull/1057), [#1059](https://github.com/kromatv/kroma/pull/1059))
- A photo is framed before it becomes an avatar ([#688](https://github.com/kromatv/kroma/pull/688))
- The device list shows the app version on each device, and an app too old for its server says so ([#677](https://github.com/kromatv/kroma/pull/677), [#680](https://github.com/kromatv/kroma/pull/680))

### Languages

- Eight new interface languages, in beta: Korean, German, Spanish, Japanese, Brazilian Portuguese, Vietnamese, Simplified Chinese, and Arabic laid out right to left ([#1021](https://github.com/kromatv/kroma/pull/1021), [#1044](https://github.com/kromatv/kroma/pull/1044), [#1048](https://github.com/kromatv/kroma/pull/1048), [#1051](https://github.com/kromatv/kroma/pull/1051), [#1122](https://github.com/kromatv/kroma/pull/1122))
- One language picker shows each language's flag and both its names, in every app ([#1052](https://github.com/kromatv/kroma/pull/1052))
- English is the source language. The French was rewritten to read as written in French ([#724](https://github.com/kromatv/kroma/pull/724), [#848](https://github.com/kromatv/kroma/pull/848), [#849](https://github.com/kromatv/kroma/pull/849), [#850](https://github.com/kromatv/kroma/pull/850), [#861](https://github.com/kromatv/kroma/pull/861), [#866](https://github.com/kromatv/kroma/pull/866), [#919](https://github.com/kromatv/kroma/pull/919))
- Plurals, runtimes, hours and sizes follow each language's own rules ([#1034](https://github.com/kromatv/kroma/pull/1034), [#1045](https://github.com/kromatv/kroma/pull/1045), [#1046](https://github.com/kromatv/kroma/pull/1046))
- One catalog serves every reader titles, synopses, genres and posters in their own language, falling back to English field by field ([#155](https://github.com/kromatv/kroma/pull/155), [#944](https://github.com/kromatv/kroma/pull/944))

### Library and metadata

- A .nfo beside a title or an episode is read: its TMDB, IMDb or TheTVDB id matches the title, and its text comes before the provider's ([#976](https://github.com/kromatv/kroma/pull/976), [#978](https://github.com/kromatv/kroma/pull/978), [#981](https://github.com/kromatv/kroma/pull/981), [#988](https://github.com/kromatv/kroma/pull/988), [#994](https://github.com/kromatv/kroma/pull/994))
- Posters, backdrops, logos and episode thumbnails kept beside the files come before fetched ones ([#970](https://github.com/kromatv/kroma/pull/970), [#973](https://github.com/kromatv/kroma/pull/973), [#984](https://github.com/kromatv/kroma/pull/984), [#985](https://github.com/kromatv/kroma/pull/985))
- Edit info lets a library manager correct a title's name, year, summary, genres, release date, sort title, tagline, original title, directors, cast, studios and age rating, with suggestions from TMDB ([#975](https://github.com/kromatv/kroma/pull/975), [#982](https://github.com/kromatv/kroma/pull/982), [#983](https://github.com/kromatv/kroma/pull/983), [#1015](https://github.com/kromatv/kroma/pull/1015), [#1030](https://github.com/kromatv/kroma/pull/1030), [#1035](https://github.com/kromatv/kroma/pull/1035), [#1039](https://github.com/kromatv/kroma/pull/1039), [#1040](https://github.com/kromatv/kroma/pull/1040), [#1047](https://github.com/kromatv/kroma/pull/1047), [#1049](https://github.com/kromatv/kroma/pull/1049), [#1053](https://github.com/kromatv/kroma/pull/1053))
- A library manager uploads a poster, backdrop, logo, season poster or episode thumbnail, or takes one from a link, and writes an episode's name, air date and summary ([#974](https://github.com/kromatv/kroma/pull/974), [#989](https://github.com/kromatv/kroma/pull/989), [#997](https://github.com/kromatv/kroma/pull/997), [#999](https://github.com/kromatv/kroma/pull/999), [#1006](https://github.com/kromatv/kroma/pull/1006), [#1009](https://github.com/kromatv/kroma/pull/1009))
- When Fix the match finds nothing, it offers to edit the title's info ([#995](https://github.com/kromatv/kroma/pull/995))
- On the web, a title's admin actions sit in one Manage menu in its hero, with its treatments and Reprocess ([#1138](https://github.com/kromatv/kroma/pull/1138))
- A show's seasons are a row of posters, TMDB's when none is kept beside the files ([#986](https://github.com/kromatv/kroma/pull/986), [#987](https://github.com/kromatv/kroma/pull/987))
- An episode that is not on disk shows its title, still and air date ([#265](https://github.com/kromatv/kroma/pull/265))
- A title's files rank within their edition, and HDR is named ([#220](https://github.com/kromatv/kroma/pull/220), [#223](https://github.com/kromatv/kroma/pull/223))
- Monitored titles, a missing list and quality rules an admin writes, as in Sonarr and Radarr ([#287](https://github.com/kromatv/kroma/pull/287))
- The library watcher picks up new, moved and renamed files as soon as the libraries are set in Admin ([#720](https://github.com/kromatv/kroma/pull/720), [#993](https://github.com/kromatv/kroma/pull/993))
- A title whose file is gone is marked absent and keeps its watch state ([#885](https://github.com/kromatv/kroma/pull/885))

### Bringing over Plex, Jellyfin and Emby

- A new server opens a guided setup that can bring a Plex or Jellyfin server over, and Admin > Import runs the same import later ([#795](https://github.com/kromatv/kroma/pull/795), [#883](https://github.com/kromatv/kroma/pull/883), [#923](https://github.com/kromatv/kroma/pull/923))
- KROMA finds Plex, Jellyfin and Emby servers on the network, signs in to them and reads their libraries, users, watch state and plays ([#794](https://github.com/kromatv/kroma/pull/794), [#796](https://github.com/kromatv/kroma/pull/796), [#879](https://github.com/kromatv/kroma/pull/879), [#924](https://github.com/kromatv/kroma/pull/924))
- An import brings each person's watched titles, resume points, favourites and plays, marked with the server they came from. The newer state wins ([#810](https://github.com/kromatv/kroma/pull/810), [#819](https://github.com/kromatv/kroma/pull/819), [#907](https://github.com/kromatv/kroma/pull/907), [#909](https://github.com/kromatv/kroma/pull/909), [#910](https://github.com/kromatv/kroma/pull/910))
- The other server's users become accounts that wait on an invitation, and a Plex Home user's state opens with that user's PIN ([#805](https://github.com/kromatv/kroma/pull/805), [#869](https://github.com/kromatv/kroma/pull/869))
- The libraries the owner keeps become sources, and each file keeps the title the other server gave it ([#803](https://github.com/kromatv/kroma/pull/803), [#811](https://github.com/kromatv/kroma/pull/811))
- An import runs as a job the owner watches, cancels and runs again ([#799](https://github.com/kromatv/kroma/pull/799), [#800](https://github.com/kromatv/kroma/pull/800))

### Television apps

- Samsung TVs from Tizen 6.0 and LG TVs from webOS 4 get a native app, built with every release. Older Samsungs keep the web app ([#585](https://github.com/kromatv/kroma/pull/585), [#654](https://github.com/kromatv/kroma/pull/654), [#671](https://github.com/kromatv/kroma/pull/671))
- Holding a Samsung remote's mic button searches by voice ([#652](https://github.com/kromatv/kroma/pull/652))
- A television that is off stays in the cast list. Picking it starts KROMA on it and plays ([#828](https://github.com/kromatv/kroma/pull/828))
- Picture-in-picture on Apple TV and Android TV ([#412](https://github.com/kromatv/kroma/pull/412))
- A focused control on Apple TV lifts, tilts and catches the light ([#413](https://github.com/kromatv/kroma/pull/413))
- Settings is a two-pane screen that holds About and the PIN ([#296](https://github.com/kromatv/kroma/pull/296), [#302](https://github.com/kromatv/kroma/pull/302))
- On a Samsung, the home draws 97% of its frames on time instead of 70%, and the Films grid 90% instead of 34% ([#293](https://github.com/kromatv/kroma/pull/293), [#297](https://github.com/kromatv/kroma/pull/297))
- The web app runs on Samsung and LG sets back to Tizen 3.0 and webOS 4 ([#100](https://github.com/kromatv/kroma/pull/100), [#415](https://github.com/kromatv/kroma/pull/415), [#417](https://github.com/kromatv/kroma/pull/417), [#782](https://github.com/kromatv/kroma/pull/782), [#785](https://github.com/kromatv/kroma/pull/785), [#787](https://github.com/kromatv/kroma/pull/787))
- Crash reporting, off unless the viewer turns it on, and an About screen with the platform, CPU and memory ([#90](https://github.com/kromatv/kroma/pull/90), [#101](https://github.com/kromatv/kroma/pull/101))

### Phone

- The player opens upright, with the controls under the picture, and says why a playback failed ([#409](https://github.com/kromatv/kroma/pull/409))
- The app opens on the KROMA film, upright when the phone is upright, with the same sound either way ([#520](https://github.com/kromatv/kroma/pull/520), [#1141](https://github.com/kromatv/kroma/pull/1141))
- The app language and the system's per-app language follow each other ([#1058](https://github.com/kromatv/kroma/pull/1058))
- Android asks for nearby devices and notifications only when it needs them ([#469](https://github.com/kromatv/kroma/pull/469), [#473](https://github.com/kromatv/kroma/pull/473), [#475](https://github.com/kromatv/kroma/pull/475), [#691](https://github.com/kromatv/kroma/pull/691))
- The Android app reaches a server at an http:// address ([#372](https://github.com/kromatv/kroma/pull/372))

### Desktop

- The Mac app fills a window of any shape, with picture-in-picture, media keys and hover seeking ([#438](https://github.com/kromatv/kroma/pull/438))
- An Intel Mac build, a styled installer window, and updates that follow the server's channel ([#326](https://github.com/kromatv/kroma/pull/326), [#420](https://github.com/kromatv/kroma/pull/420), [#421](https://github.com/kromatv/kroma/pull/421))
- The Linux app opens in one window, SteamOS included ([#185](https://github.com/kromatv/kroma/pull/185), [#192](https://github.com/kromatv/kroma/pull/192))

### Web app

- ⌘K or Ctrl+K opens Quick access, to go to a page or run an action ([#547](https://github.com/kromatv/kroma/pull/547), [#1059](https://github.com/kromatv/kroma/pull/1059))
- The first screen loads 28% less JavaScript and paints 16% sooner ([#353](https://github.com/kromatv/kroma/pull/353), [#399](https://github.com/kromatv/kroma/pull/399), [#526](https://github.com/kromatv/kroma/pull/526), [#530](https://github.com/kromatv/kroma/pull/530))
- Back on a title's page returns to the page it was opened from ([#980](https://github.com/kromatv/kroma/pull/980))
- The sidebar names the exact build and copies it for a bug report ([#598](https://github.com/kromatv/kroma/pull/598))
- An About page lists the builds in use and every open source package KROMA ships ([#1036](https://github.com/kromatv/kroma/pull/1036))

### Administration

- A dashboard and a Watch history screen, with the plays nobody watched left out ([#183](https://github.com/kromatv/kroma/pull/183))
- Scheduled backups save the server each night into a folder the owner picks and keep the last seven. A restore keeps this server's libraries and now brings back passkeys, subtitles and match corrections ([#251](https://github.com/kromatv/kroma/pull/251), [#881](https://github.com/kromatv/kroma/pull/881), [#884](https://github.com/kromatv/kroma/pull/884))
- The server offers the newest build of its update channel, the Synology package installs it, and the owner restarts the server from Admin ([#323](https://github.com/kromatv/kroma/pull/323), [#455](https://github.com/kromatv/kroma/pull/455), [#524](https://github.com/kromatv/kroma/pull/524), [#561](https://github.com/kromatv/kroma/pull/561))
- The Synology package installs on 64-bit ARM models from DSM 7.2, beside Intel and AMD ones, and the updater offers each server only builds made for its processor ([#1129](https://github.com/kromatv/kroma/pull/1129))
- Admin > Performance shows where every request, job and database query spends its time, and exports it ([#933](https://github.com/kromatv/kroma/pull/933), [#968](https://github.com/kromatv/kroma/pull/968), [#1074](https://github.com/kromatv/kroma/pull/1074), [#1174](https://github.com/kromatv/kroma/pull/1174), [#1178](https://github.com/kromatv/kroma/pull/1178))
- Admin > Network shows each outbound connection live, by module, with rules to block a host or send it through the VPN ([#516](https://github.com/kromatv/kroma/pull/516), [#517](https://github.com/kromatv/kroma/pull/517), [#615](https://github.com/kromatv/kroma/pull/615), [#684](https://github.com/kromatv/kroma/pull/684))
- At home, apps reach the server straight over the local network. Direct connection at home turns it off ([#601](https://github.com/kromatv/kroma/pull/601))
- The server sends one anonymous report a day, unless Anonymous usage statistics is turned off ([#153](https://github.com/kromatv/kroma/pull/153), [#207](https://github.com/kromatv/kroma/pull/207), [#596](https://github.com/kromatv/kroma/pull/596))
- A module declares its notification types, a reader mutes one, repeats fold together, and the inbox archives ([#449](https://github.com/kromatv/kroma/pull/449), [#461](https://github.com/kromatv/kroma/pull/461), [#540](https://github.com/kromatv/kroma/pull/540), [#614](https://github.com/kromatv/kroma/pull/614))
- An admin can ask a signed-in television what its screen shows ([#1020](https://github.com/kromatv/kroma/pull/1020))

### Modules

- Every module is one WebAssembly component that installs on every platform and reaches only what it declares ([#114](https://github.com/kromatv/kroma/pull/114), [#508](https://github.com/kromatv/kroma/pull/508), [#523](https://github.com/kromatv/kroma/pull/523), [#546](https://github.com/kromatv/kroma/pull/546), [#559](https://github.com/kromatv/kroma/pull/559))
- Before an install, a module's Security card shows what it will read, change and reach, and the install is held to that ([#565](https://github.com/kromatv/kroma/pull/565), [#573](https://github.com/kromatv/kroma/pull/573), [#843](https://github.com/kromatv/kroma/pull/843))
- The Store offers the newest module version this server can run, and modules ship on their own versions ([#629](https://github.com/kromatv/kroma/pull/629), [#637](https://github.com/kromatv/kroma/pull/637), [111958a84](https://github.com/kromatv/kroma/commit/111958a84))
- Downloads come from Usenet too ([#723](https://github.com/kromatv/kroma/pull/723))
- The VPN connects to Mullvad by country and to Proton from its file, and keeps torrents and indexers behind it ([#501](https://github.com/kromatv/kroma/pull/501), [#562](https://github.com/kromatv/kroma/pull/562), [#616](https://github.com/kromatv/kroma/pull/616), [#623](https://github.com/kromatv/kroma/pull/623))
- The tracker catalog keeps itself current ([#611](https://github.com/kromatv/kroma/pull/611))
- A module can be written outside this repository, against @kromatv/sdk, with a guide for each task under docs/modules ([#196](https://github.com/kromatv/kroma/pull/196), [#1171](https://github.com/kromatv/kroma/pull/1171))
- Admin > Modules > Registries can turn on Community: modules from independent authors, published with `kroma publish`. Every bundle is signed, and a module updates only from the key it was installed with ([#1154](https://github.com/kromatv/kroma/pull/1154))
- For module authors, one `kroma` crate: a route is typed and gives the frontend a generated client, a setting is declared in module.json and drawn by the host, and a point is a typed contract both sides pin in a file ([#1150](https://github.com/kromatv/kroma/pull/1150), [#1151](https://github.com/kromatv/kroma/pull/1151), [#1159](https://github.com/kromatv/kroma/pull/1159), [#1160](https://github.com/kromatv/kroma/pull/1160), [#1161](https://github.com/kromatv/kroma/pull/1161), [#1164](https://github.com/kromatv/kroma/pull/1164), [#1166](https://github.com/kromatv/kroma/pull/1166), [#1167](https://github.com/kromatv/kroma/pull/1167), [#1168](https://github.com/kromatv/kroma/pull/1168))
- For module authors, a schema is a folder of locked SQL files that `kroma check` holds, and a test runs with no socket and no mock on TestApp, FakeUpstream and moduleHost ([#1145](https://github.com/kromatv/kroma/pull/1145), [#1148](https://github.com/kromatv/kroma/pull/1148), [#1149](https://github.com/kromatv/kroma/pull/1149), [#1163](https://github.com/kromatv/kroma/pull/1163), [#1165](https://github.com/kromatv/kroma/pull/1165), [#1169](https://github.com/kromatv/kroma/pull/1169))
- For module authors, `kroma dev` reinstalls in about a second, shows a frontend save in the open page and starts a throwaway server when none answers, and `kroma login` signs in with a code approved in the browser ([#1144](https://github.com/kromatv/kroma/pull/1144), [#1155](https://github.com/kromatv/kroma/pull/1155), [#1156](https://github.com/kromatv/kroma/pull/1156), [#1157](https://github.com/kromatv/kroma/pull/1157), [#1158](https://github.com/kromatv/kroma/pull/1158))

### Security

- The server is hardened for exposure on the internet: subtitle routes check the title, fetches cannot reach the server's own network, keys stay off command lines, and ffmpeg opens local files only ([#387](https://github.com/kromatv/kroma/pull/387), [#500](https://github.com/kromatv/kroma/pull/500), [#502](https://github.com/kromatv/kroma/pull/502), [#504](https://github.com/kromatv/kroma/pull/504), [#506](https://github.com/kromatv/kroma/pull/506), [#515](https://github.com/kromatv/kroma/pull/515), [#928](https://github.com/kromatv/kroma/pull/928))
- A module cannot act for another or read the server's secrets, and writes only inside the folders the host checked ([#503](https://github.com/kromatv/kroma/pull/503), [#836](https://github.com/kromatv/kroma/pull/836), [#839](https://github.com/kromatv/kroma/pull/839), [#840](https://github.com/kromatv/kroma/pull/840), [#844](https://github.com/kromatv/kroma/pull/844))
- A copy of the data folder signs nobody in, and a long password no longer slows every sign-in ([#624](https://github.com/kromatv/kroma/pull/624), [#838](https://github.com/kromatv/kroma/pull/838))
- Dependencies updated to close published advisories, among them a wasmtime sandbox escape on Windows ([#535](https://github.com/kromatv/kroma/pull/535), [#793](https://github.com/kromatv/kroma/pull/793), [#818](https://github.com/kromatv/kroma/pull/818), [#845](https://github.com/kromatv/kroma/pull/845), [#902](https://github.com/kromatv/kroma/pull/902), [#927](https://github.com/kromatv/kroma/pull/927), [#941](https://github.com/kromatv/kroma/pull/941))

### Performance

- Progress saves, job runs and the search index write in batches, so a busy server no longer holds requests behind its database ([#349](https://github.com/kromatv/kroma/pull/349), [#1113](https://github.com/kromatv/kroma/pull/1113), [#1115](https://github.com/kromatv/kroma/pull/1115), [#1116](https://github.com/kromatv/kroma/pull/1116), [#1117](https://github.com/kromatv/kroma/pull/1117), [#1118](https://github.com/kromatv/kroma/pull/1118), [#1119](https://github.com/kromatv/kroma/pull/1119), [#1139](https://github.com/kromatv/kroma/pull/1139))
- The home counts its titles from narrow indexes instead of reading each title's metadata ([#1076](https://github.com/kromatv/kroma/pull/1076))
- Background media work runs one pass at a time while someone watches, waits for memory instead of pushing the server into swap, and gives way to other reads on the disk ([#716](https://github.com/kromatv/kroma/pull/716), [#969](https://github.com/kromatv/kroma/pull/969), [#1134](https://github.com/kromatv/kroma/pull/1134), [#1135](https://github.com/kromatv/kroma/pull/1135))
- The database page caches share 64 MB between all connections, which leaves a small NAS more memory ([#1136](https://github.com/kromatv/kroma/pull/1136))
- Posters and TMDB lookups reuse one kept connection instead of opening a new one each, which on a small NAS took most of a poster's time ([#1175](https://github.com/kromatv/kroma/pull/1175), [#1180](https://github.com/kromatv/kroma/pull/1180))
- Person pages and the series list answer from memory, and a write clears only the caches of the tables it touched, so the search index is no longer thrown away every minute ([#1176](https://github.com/kromatv/kroma/pull/1176), [#1177](https://github.com/kromatv/kroma/pull/1177), [#1179](https://github.com/kromatv/kroma/pull/1179))
- A season's texts are asked of TMDB once, and only in the languages still missing ([#1173](https://github.com/kromatv/kroma/pull/1173))
- The home opens at once from the one held for that viewer while a fresh one builds behind it for the next visit. What the viewer just watched, marked or saved still shows straight away ([#1183](https://github.com/kromatv/kroma/pull/1183))
- A scan only enriches what changed ([#442](https://github.com/kromatv/kroma/pull/442), [#458](https://github.com/kromatv/kroma/pull/458), [#543](https://github.com/kromatv/kroma/pull/543))
- One re-encode per viewer, and a ceiling per server ([#440](https://github.com/kromatv/kroma/pull/440))
- A 4K file is scaled down for a television that stops at 1080p, on an Intel NAS's GPU when it has one, and a Raspberry Pi 4 re-encodes on its H.264 chip ([#178](https://github.com/kromatv/kroma/pull/178), [#181](https://github.com/kromatv/kroma/pull/181), [#342](https://github.com/kromatv/kroma/pull/342), [#348](https://github.com/kromatv/kroma/pull/348), [#829](https://github.com/kromatv/kroma/pull/829), [#831](https://github.com/kromatv/kroma/pull/831))
- The Synology package shrinks from 158 MB to 32 MB ([#340](https://github.com/kromatv/kroma/pull/340), [#344](https://github.com/kromatv/kroma/pull/344))

### Fixed

- A paused film no longer starts by itself, and plays on after a long pause ([#174](https://github.com/kromatv/kroma/pull/174), [#772](https://github.com/kromatv/kroma/pull/772), [#781](https://github.com/kromatv/kroma/pull/781), [#789](https://github.com/kromatv/kroma/pull/789))
- A remux no longer freezes for half a second at a time ([#124](https://github.com/kromatv/kroma/pull/124), [#249](https://github.com/kromatv/kroma/pull/249))
- A Blu-ray remux plays through instead of looping on the same seconds, and one that stopped with an error in Chrome on a Mac now plays ([#1108](https://github.com/kromatv/kroma/pull/1108), [#1110](https://github.com/kromatv/kroma/pull/1110), [#1111](https://github.com/kromatv/kroma/pull/1111), [#1142](https://github.com/kromatv/kroma/pull/1142))
- A seek into a running remux starts where it lands, and subtitles stay in step after buffering ([#715](https://github.com/kromatv/kroma/pull/715), [#823](https://github.com/kromatv/kroma/pull/823), [#824](https://github.com/kromatv/kroma/pull/824))
- A sound track that starts after the picture stays in sync in Chrome ([#1162](https://github.com/kromatv/kroma/pull/1162))
- The next episode keeps the chosen subtitles and stays in fullscreen ([#261](https://github.com/kromatv/kroma/pull/261), [#262](https://github.com/kromatv/kroma/pull/262))
- A TV app plays the audio track the viewer chose ([#582](https://github.com/kromatv/kroma/pull/582), [#804](https://github.com/kromatv/kroma/pull/804))
- Play on TV from a show's page starts the episode ([#285](https://github.com/kromatv/kroma/pull/285))
- Shows grouped in one subfolder no longer merge, and a library folder that is a link is scanned ([#204](https://github.com/kromatv/kroma/pull/204), [#943](https://github.com/kromatv/kroma/pull/943))
- A file in a Series library is always an episode ([#942](https://github.com/kromatv/kroma/pull/942))
- Audio a player cannot decode is converted instead of playing silent ([#94](https://github.com/kromatv/kroma/pull/94))
- Back on Android TV no longer quits the player, and Menu on Apple TV backs out one screen ([#97](https://github.com/kromatv/kroma/pull/97), [#104](https://github.com/kromatv/kroma/pull/104))
- A held OK on Android TV no longer presses what it just opened ([#690](https://github.com/kromatv/kroma/pull/690))
- A title whose probe was cut short no longer stays empty ([#445](https://github.com/kromatv/kroma/pull/445))
- A media pass cut short by a restart starts again five minutes after the server is back, not a day later ([#1137](https://github.com/kromatv/kroma/pull/1137))
- Tapping Play several times on an iPhone opens one player ([#407](https://github.com/kromatv/kroma/pull/407))
- A cleared image cache fills itself again ([#265](https://github.com/kromatv/kroma/pull/265))
- A module that fails inside a page no longer takes the page down ([#1170](https://github.com/kromatv/kroma/pull/1170))
- A module turned off stays off after an update or a reinstall ([#1182](https://github.com/kromatv/kroma/pull/1182))

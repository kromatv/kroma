"""Two formats in one track: parts of an H.265 film and of the same film in H.264, one after the other."""
import struct, subprocess, sys

FPS, PART, PARTS = 24, 96, 8


def ffmpeg(out, codec):
    bit = f"if(lt(Y,H/2),if(lt(X,W*12/16),235*mod(floor(N/pow(2,floor(X/(W/16)))),2)+16*(1-mod(floor(N/pow(2,floor(X/(W/16)))),2)),120),128+60*sin((X+N)/9)*cos((Y-N)/7))"
    src = f"color=c=gray:s=320x180:r={FPS}:d={PART * PARTS / FPS},format=yuv420p,geq=lum='{bit}':cb=128:cr=128,format=yuv420p,scale=1920:1080:flags=neighbor"
    tone = f"sine=f=330:r=48000:d={PART * PARTS / FPS}"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', src, '-f', 'lavfi', '-i', tone, *codec,
                    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                    '-c:a', 'aac', '-b:a', '96k', '-video_track_timescale', '24000',
                    '-movflags', 'frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets', out], check=True)


def boxes(data, at=0, end=None):
    end = len(data) if end is None else end
    while at < end:
        size, kind = struct.unpack('>I4s', data[at:at + 8])
        yield kind.decode('latin1'), data[at:at + size]
        at += size


def box(kind, body):
    return struct.pack('>I4s', len(body) + 8, kind.encode()) + body


def change(data, path, how):
    """The box `data` with the one at `path` inside changed."""
    if not path:
        return how(data)
    kind = data[4:8].decode('latin1')
    head = {'stsd': 16, 'dref': 16}.get(kind, 8)
    inside = b''.join(change(b, path[1:], how) if k == path[0] else b for k, b in boxes(data, head))
    return data[:0] + struct.pack('>I', head + len(inside)) + data[4:head] + inside


def find(data, *path):
    for kind in path:
        head = 16 if data[4:8] == b'stsd' else 8
        data = next(b for k, b in boxes(data, head) if k == kind)
    return data


def video(moov, how):
    done = []
    def each(k, b):
        if k == 'trak' and not done:
            done.append(1)
            return change(b, ['mdia', 'minf', 'stbl', 'stsd'], how)
        return b
    inside = b''.join(each(k, b) for k, b in boxes(moov, 8))
    return box('moov', inside)


def second(moof):
    """The part says that its pictures are of the second format."""
    def tfhd(b):
        flags = struct.unpack('>I', b[8:12])[0]
        assert not flags & 2 and not flags & 1
        return box('tfhd', struct.pack('>I', flags | 2) + b[12:16] + struct.pack('>I', 2) + b[16:])
    trafs = 0
    out = b''
    for k, b in boxes(moof, 8):
        if k == 'traf':
            trafs += 1
            if trafs == 1:
                b = change(b, ['tfhd'], tfhd)
        out += b
    moof = box('moof', out)
    def trun(b):
        flags = struct.unpack('>I', b[8:12])[0]
        assert flags & 1
        return b[:16] + struct.pack('>i', struct.unpack('>i', b[16:20])[0] + 4) + b[20:]
    out = b''.join(change(b, ['trun'], trun) if k == 'traf' else b for k, b in boxes(moof, 8))
    return box('moof', out)


def parts(data):
    every = list(boxes(data))
    moofs = [i for i, (k, _) in enumerate(every) if k == 'moof']
    return dict((k, b) for k, b in every if k in ('ftyp', 'moov')), [(every[i][1], every[i + 1][1]) for i in moofs]


def main(folder):
    hevc, h264 = f'{folder}/hevc.mp4', f'{folder}/h264.mp4'
    ffmpeg(hevc, ['-pix_fmt', 'yuv420p10le', '-c:v', 'libx265', '-tag:v', 'hvc1', '-preset', 'veryfast', '-x265-params',
                  f'log-level=none:keyint={PART}:min-keyint={PART}:scenecut=0:open-gop=0:bframes=3', '-b:v', '2M'])
    ffmpeg(h264, ['-vf', 'scale=1280:720', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-g', str(PART), '-sc_threshold', '0', '-bf', '0',
                  '-b:v', '1M'])
    one, first = parts(open(hevc, 'rb').read())
    other, last = parts(open(h264, 'rb').read())
    entry = find([b for k, b in boxes(other['moov'], 8) if k == 'trak'][0], 'mdia', 'minf', 'stbl', 'stsd')[16:]
    both = video(one['moov'], lambda b: box('stsd', b[8:12] + struct.pack('>I', 2) + b[16:] + entry))
    out = one['ftyp'] + both
    print(len(first), len(last), 'parts')
    for n, (a, b) in enumerate(zip(first, last)):
        out += b''.join(a) if n % 2 == 0 else second(b[0]) + b[1]
    open(f'{folder}/mixed.mp4', 'wb').write(out)


main(sys.argv[1])

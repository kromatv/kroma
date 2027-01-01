interface LivePictureProps {
  src: string;
  /** In px. All of its parent when left out. */
  side?: number;
}

/** A picture redrawn many times a second. One `<img>` takes each new address in
 *  turn and keeps the picture before until the next can be drawn, where `Img`
 *  starts a new one and shows nothing meanwhile. */
export function LivePicture({ src, side }: Readonly<LivePictureProps>) {
  return (
    <img
      src={src}
      alt=""
      decoding="sync"
      draggable={false}
      style={side ? { width: side, height: side, borderRadius: side / 4 } : s.whole}
    />
  );
}

const s = { whole: { position: 'absolute', inset: 0, width: '100%', height: '100%' } } as const;

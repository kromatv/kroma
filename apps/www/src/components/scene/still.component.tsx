import { picture } from '#site/lib/pictures';

export interface StillProps {
  /** The name of the picture, in `src/assets/home`. */
  of: string;
  /** Whether it is on the first screen of its page, where it is worth being fetched first. */
  isFirst?: boolean;
}

/** The still picture of a live scene, and another one for a phone: `<of>-tall`. */
export function Still({ of, isFirst = false }: Readonly<StillProps>) {
  return (
    <picture>
      <source media="(max-width: 40rem)" srcSet={picture(`${of}-tall`)} />
      <img
        src={picture(of)}
        alt=""
        {...(isFirst ? { fetchPriority: 'high' } : { loading: 'lazy' })}
      />
    </picture>
  );
}

const CSI = '\x1b[';

const wrap = (code: string) => (text: string) =>
  process.stdout.isTTY && !process.env.NO_COLOR ? `${CSI}${code}m${text}${CSI}0m` : text;

export const style = {
  bold: wrap('1'),
  dim: wrap('2'),
  red: wrap('31'),
  green: wrap('32'),
  yellow: wrap('33'),
  cyan: wrap('36'),
};

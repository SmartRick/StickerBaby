export const colors = {
  background: '#F2F8FF', ink: '#22304A', soft: '#6F8098', faint: '#9AA9BD',
  blue: '#4A8DF8', pale: '#EAF3FF', border: '#E2ECF9', white: '#FFFFFF',
  cream: '#FFF5DF', green: '#49AA8D', red: '#DF7083', lilac: '#EDE6FF',
};
export const font = { regular: 'BabyRegular', bold: 'BabyBold' };
/** 资源圆体的原生 hhea 行高是 1.448em，必须在 Text 上显式收敛。 */
export const lineFor = (size: number) => Math.round(size * 1.25);
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 };

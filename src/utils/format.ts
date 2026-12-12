function formatIndianNumber(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  const negative = value < 0;
  const abs = Math.abs(value);
  const rounded = Math.round(abs * 100) / 100;
  const [intPart, decPart] = String(rounded).split('.');
  let formattedInt = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    formattedInt = `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
  }
  const result = decPart ? `${formattedInt}.${decPart}` : formattedInt;
  return negative ? `-₹${result}` : `₹${result}`;
}

export const formatMoney = (value: number) => formatIndianNumber(value);

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

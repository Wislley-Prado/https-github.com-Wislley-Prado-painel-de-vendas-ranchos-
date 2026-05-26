import { Reservation, MonthlySummary } from './types';

// Format values to Brazilian Real (R$)
export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

// Format date from YYYY-MM-DD to DD/MM/AAAA
export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

// Get month name in Portuguese
export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export function getMonthName(dateStr: string): string {
  if (!dateStr) return '';
  const monthIdx = parseInt(dateStr.split('-')[1], 10) - 1;
  return MONTH_NAMES[monthIdx] || '';
}

export function getMonthNum(dateStr: string): number {
  if (!dateStr) return 0;
  return parseInt(dateStr.split('-')[1], 10);
}

// Compute metrics based on filtered reservations list
export function calculateMetrics(reservations: Reservation[]) {
  const activeReservations = reservations.filter(r => r.status === 'Confirmada');
  
  const grossBilling = activeReservations.reduce((sum, r) => sum + r.totalValue, 0);
  const receivedValue = activeReservations.reduce((sum, r) => sum + r.signalValue, 0);
  const toReceiveValue = Math.max(0, grossBilling - receivedValue);
  
  const guestsCount = activeReservations.reduce((sum, r) => sum + r.guestsCount, 0);
  const totalReservations = activeReservations.length;
  
  const averageTicket = totalReservations > 0 ? grossBilling / totalReservations : 0;
  const averageGuests = totalReservations > 0 ? guestsCount / totalReservations : 0;

  return {
    grossBilling,
    receivedValue,
    toReceiveValue,
    guestsCount,
    totalReservations,
    averageTicket,
    averageGuests
  };
}

// Compute data categorized by Month for bar graphs
export function getMonthlyProgress(reservations: Reservation[]): MonthlySummary[] {
  const activeReservations = reservations.filter(r => r.status === 'Confirmada');
  
  return MONTH_NAMES.map((name, idx) => {
    const monthNum = idx + 1;
    const monthReservations = activeReservations.filter(r => getMonthNum(r.checkIn) === monthNum);
    
    const gross = monthReservations.reduce((sum, r) => sum + r.totalValue, 0);
    const rec = monthReservations.reduce((sum, r) => sum + r.signalValue, 0);
    const toRec = Math.max(0, gross - rec);
    const guests = monthReservations.reduce((sum, r) => sum + r.guestsCount, 0);
    
    return {
      month: name,
      monthNum,
      grossBilling: gross,
      receivedValue: rec,
      toReceiveValue: toRec,
      guestsCount: guests,
      reservationsCount: monthReservations.length
    };
  });
}

// Parse pasted spreadsheet text (tab-separated or comma-separated)
export function parseSpreadsheetPaste(text: string): Omit<Reservation, 'id'>[] {
  if (!text || !text.trim()) return [];
  
  const lines = text.trim().split(/\r?\n/);
  const parsed: Omit<Reservation, 'id'>[] = [];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip header line if is looks like one
    if (i === 0 && (line.toLowerCase().includes('check') || line.toLowerCase().includes('valor') || line.toLowerCase().includes('hóspede') || line.toLowerCase().includes('origem'))) {
      continue;
    }
    
    // Split by tab (usually copied from sheets) or comma
    const cells = line.split(/\t|,/);
    if (cells.length < 3) continue;
    
    // Core Columns Pattern: Check-In (A), Valor Total (B), Sinal (C), Hóspedes (D), Origem (E)
    // A: Check-In
    let checkIn = cells[0]?.trim() || '';
    // Standardize DD/MM/AAAA to YYYY-MM-DD
    if (checkIn.includes('/')) {
      const parts = checkIn.split('/');
      if (parts.length === 3) {
        const d = parts[0].padStart(2, '0');
        const m = parts[1].padStart(2, '0');
        let y = parts[2];
        if (y.length === 2) y = '20' + y; // auto-fix 26 to 2026
        checkIn = `${y}-${m}-${d}`;
      }
    }
    
    // B: Valor Total
    const totalValStr = cells[1]?.replace(/[R$\s.]/g, '').replace(',', '.') || '0';
    const totalValue = parseFloat(totalValStr) || 0;
    
    // C: Sinal/Entrada
    const signalValStr = cells[2]?.replace(/[R$\s.]/g, '').replace(',', '.') || '0';
    const signalValue = parseFloat(signalValStr) || 0;
    
    // D: Guests
    const guestsVal = cells[3]?.trim() || '2';
    const guestsCount = parseInt(guestsVal, 10) || 2;
    
    // E: Origin (Marketing channel)
    let origin = cells[4]?.trim() || 'Outros';
    // Match common aliases
    const lowerOrig = origin.toLowerCase();
    if (lowerOrig.includes('insta')) origin = 'Instagram';
    else if (lowerOrig.includes('indic') || lowerOrig.includes('boca')) origin = 'Indicação (Boca a Boca)';
    else if (lowerOrig.includes('air')) origin = 'Airbnb';
    else if (lowerOrig.includes('book')) origin = 'Booking.com';
    else if (lowerOrig.includes('goog')) origin = 'Google Search';
    else if (origin === '') origin = 'Outros';
    
    // Guest Name - If there is a final/leading column
    const guestName = cells[5]?.trim() || `Hóspede ${100 + i}`;
    
    parsed.push({
      guestName,
      checkIn: checkIn || '2026-06-01',
      checkOut: '2026-06-08', // placeholder checkout 1 week later
      totalValue,
      signalValue,
      guestsCount,
      origin,
      status: 'Confirmada',
      notes: 'Importado da planilha'
    });
  }
  
  return parsed;
}

// Convert reservations list to CSV string
export function convertToCSV(reservations: Reservation[]): string {
  const headers = [
    'Data Check-in',
    'Nome do Hóspede',
    'Valor Total',
    'Valor Sinal',
    'A Receber',
    'Qtd Hóspedes',
    'Origem Cliente',
    'Status Reserva',
    'Status Pagamento'
  ];
  
  const rows = reservations.map(r => {
    const aReceber = Math.max(0, r.totalValue - r.signalValue);
    const statusPag = r.status === 'Cancelada' 
      ? 'Cancelada' 
      : r.signalValue >= r.totalValue 
        ? 'Fully Paid' 
        : r.signalValue > 0 
          ? 'Signal Paid' 
          : 'Pending';
          
    return [
      r.checkIn,
      `"${r.guestName.replace(/"/g, '""')}"`,
      r.totalValue,
      r.signalValue,
      aReceber,
      r.guestsCount,
      `"${r.origin}"`,
      r.status,
      statusPag
    ].join(',');
  });
  
  return [headers.join(','), ...rows].join('\n');
}

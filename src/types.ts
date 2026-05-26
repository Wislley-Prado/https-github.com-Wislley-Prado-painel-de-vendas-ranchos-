export interface Reservation {
  id: string;
  guestName: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  totalValue: number;
  signalValue: number;
  guestsCount: number;
  origin: string; // "Instagram" | "Indicação (Boca a Boca)" | "Airbnb" | "Booking.com" | "Google Search" | "Outros"
  status: 'Confirmada' | 'Cancelada';
  notes?: string;
}

export type MarketingOrigin = 'Instagram' | 'Indicação (Boca a Boca)' | 'Airbnb' | 'Booking.com' | 'Google Search' | 'Outros';

export interface MonthlySummary {
  month: string; // e.g., "Janeiro", "Fevereiro"
  monthNum: number; // 1-12
  grossBilling: number;
  receivedValue: number;
  toReceiveValue: number;
  guestsCount: number;
  reservationsCount: number;
}

export interface Rancho {
  id: string;
  name: string;
  sheetUrl?: string;
  mapping?: any;
}


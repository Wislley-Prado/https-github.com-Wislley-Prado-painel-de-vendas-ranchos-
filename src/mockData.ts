import { Reservation, Rancho } from './types';

export const INITIAL_RESERVATIONS: Reservation[] = [
  {
    id: 'res-1',
    guestName: 'Mariana Silva',
    checkIn: '2026-01-08',
    checkOut: '2026-01-11',
    totalValue: 2400,
    signalValue: 2400, // Total paid for past booking
    guestsCount: 8,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Solicitou berço para bebê.'
  },
  {
    id: 'res-2',
    guestName: 'Roberto Almeida',
    checkIn: '2026-01-15',
    checkOut: '2026-01-18',
    totalValue: 1800,
    signalValue: 900, // Partial paid
    guestsCount: 5,
    origin: 'Airbnb',
    status: 'Confirmada',
    notes: 'Check-in flexível se possível.'
  },
  {
    id: 'res-3',
    guestName: 'Ana Paula Costa',
    checkIn: '2026-02-05',
    checkOut: '2026-02-08',
    totalValue: 3200,
    signalValue: 3200,
    guestsCount: 12,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Grupo grande, família.'
  },
  {
    id: 'res-4',
    guestName: 'Juliana Mendes',
    checkIn: '2026-02-12',
    checkOut: '2026-02-15',
    totalValue: 1500,
    signalValue: 750,
    guestsCount: 4,
    origin: 'Google Search',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-5',
    guestName: 'Carlos Eduardo',
    checkIn: '2026-02-20',
    checkOut: '2026-02-23',
    totalValue: 2000,
    signalValue: 2000,
    guestsCount: 6,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-6',
    guestName: 'Beatriz Santos',
    checkIn: '2026-03-05',
    checkOut: '2026-03-09',
    totalValue: 2800,
    signalValue: 1400,
    guestsCount: 10,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Retornando pela segunda vez.'
  },
  {
    id: 'res-7',
    guestName: 'Lucas Oliveira',
    checkIn: '2026-03-19',
    checkOut: '2026-03-22',
    totalValue: 4500,
    signalValue: 4500, // Carnavenida / Holiday
    guestsCount: 14,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Aluguel do rancho completo.'
  },
  {
    id: 'res-8',
    guestName: 'Patrícia Lima',
    checkIn: '2026-04-02',
    checkOut: '2026-04-05',
    totalValue: 2100,
    signalValue: 1050,
    guestsCount: 6,
    origin: 'Booking.com',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-9',
    guestName: 'Gabriel Souza',
    checkIn: '2026-04-16',
    checkOut: '2026-04-19',
    totalValue: 2600,
    signalValue: 2600,
    guestsCount: 8,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Pediu indicações de passeios de barco.'
  },
  {
    id: 'res-10',
    guestName: 'Amanda Ferreira',
    checkIn: '2026-05-01',
    checkOut: '2026-05-04',
    totalValue: 3500,
    signalValue: 3500, // May day holiday
    guestsCount: 12,
    origin: 'Airbnb',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-11',
    guestName: 'Tiago Ramos',
    checkIn: '2026-05-14',
    checkOut: '2026-05-17',
    totalValue: 1800,
    signalValue: 900,
    guestsCount: 5,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Indicado por Ana Paula.'
  },
  {
    id: 'res-12',
    guestName: 'Bruna Nogueira',
    checkIn: '2026-05-28',
    checkOut: '2026-05-31',
    totalValue: 2400,
    signalValue: 1200,
    guestsCount: 8,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Check-in programado para quinta.'
  },
  {
    id: 'res-13',
    guestName: 'Daniel Rocha',
    checkIn: '2026-06-11',
    checkOut: '2026-06-14',
    totalValue: 2200,
    signalValue: 1100, // 50% signal
    guestsCount: 6,
    origin: 'Google Search',
    status: 'Confirmada',
    notes: 'Futuro'
  },
  {
    id: 'res-14',
    guestName: 'Camila Peixoto',
    checkIn: '2026-06-25',
    checkOut: '2026-06-28',
    totalValue: 2900,
    signalValue: 1000, // Sinal parcial para garantir reserva do meio do ano
    guestsCount: 10,
    origin: 'Airbnb',
    status: 'Confirmada',
    notes: 'Festa junina na cidade.'
  },
  {
    id: 'res-15',
    guestName: 'Fernanda Martins',
    checkIn: '2026-07-09',
    checkOut: '2026-07-12',
    totalValue: 3400,
    signalValue: 1700,
    guestsCount: 11,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Período de férias escolares.'
  },
  {
    id: 'res-16',
    guestName: 'Rodrigo Mello',
    checkIn: '2026-07-23',
    checkOut: '2026-07-26',
    totalValue: 2100,
    signalValue: 1050,
    guestsCount: 5,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-17',
    guestName: 'Larissa Vieira',
    checkIn: '2026-08-06',
    checkOut: '2026-08-09',
    totalValue: 1900,
    signalValue: 570, // 30% sinal
    guestsCount: 6,
    origin: 'Booking.com',
    status: 'Confirmada',
    notes: 'Baixa temporada.'
  },
  {
    id: 'res-18',
    guestName: 'Felipe Santana',
    checkIn: '2026-09-03',
    checkOut: '2026-09-07',
    totalValue: 3800, // Feriado Independência
    signalValue: 1900,
    guestsCount: 12,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Solicitou diária extra.'
  },
  {
    id: 'res-19',
    guestName: 'Sandra Gomes',
    checkIn: '2026-09-17',
    checkOut: '2026-09-20',
    totalValue: 1800,
    signalValue: 0, // Sem sinal recebido ainda, pendente total
    guestsCount: 4,
    origin: 'Outros',
    status: 'Confirmada',
    notes: 'Aguardando comprovante de sinal.'
  },
  {
    id: 'res-20',
    guestName: 'Marcelo Rezende',
    checkIn: '2026-10-08',
    checkOut: '2026-10-12',
    totalValue: 3100, // Holiday
    signalValue: 1550,
    guestsCount: 9,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-21',
    guestName: 'Letícia Corrêa',
    checkIn: '2026-11-12',
    checkOut: '2026-11-15',
    totalValue: 2900, // Holiday Proclamação da República
    signalValue: 1450,
    guestsCount: 8,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: ''
  },
  {
    id: 'res-22',
    guestName: 'Igor Vasconcelos',
    checkIn: '2026-12-24',
    checkOut: '2026-12-27',
    totalValue: 5000, // Natal
    signalValue: 2500,
    guestsCount: 15,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Reservado com muita antecedência.'
  },
  {
    id: 'res-23',
    guestName: 'Sofia Marques',
    checkIn: '2026-12-29',
    checkOut: '2027-01-02',
    totalValue: 8000, // Réveillon
    signalValue: 4000,
    guestsCount: 16,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Festa de final de ano.'
  },
  {
    id: 'res-24',
    guestName: 'Alexandre Lopes',
    checkIn: '2026-05-10',
    checkOut: '2026-05-12',
    totalValue: 1800,
    signalValue: 500,
    guestsCount: 6,
    origin: 'Airbnb',
    status: 'Cancelada',
    notes: 'Cancelou por motivos de saúde. Sinal ficou de crédito ou devolvido parcial.'
  }
];

export const INITIAL_RESERVATIONS_BELA_VISTA: Reservation[] = [
  {
    id: 'res-bv1',
    guestName: 'Carlos Augusto Medeiros',
    checkIn: '2026-01-10',
    checkOut: '2026-01-13',
    totalValue: 3100,
    signalValue: 1550,
    guestsCount: 8,
    origin: 'Instagram',
    status: 'Confirmada',
    notes: 'Exigiu Wi-Fi potente para home office e indicou um vizinho.'
  },
  {
    id: 'res-bv2',
    guestName: 'Fernanda de Souza',
    checkIn: '2026-02-14',
    checkOut: '2026-02-17',
    totalValue: 2400,
    signalValue: 2400,
    guestsCount: 5,
    origin: 'Airbnb',
    status: 'Confirmada',
    notes: 'Comemoração de aniversário familiar.'
  },
  {
    id: 'res-bv3',
    guestName: 'Cláudio Ferreira Prado',
    checkIn: '2026-03-12',
    checkOut: '2026-03-15',
    totalValue: 1800,
    signalValue: 900,
    guestsCount: 4,
    origin: 'Indicação (Boca a Boca)',
    status: 'Confirmada',
    notes: 'Solicitou recomendação de passeios fluviais e barco.'
  },
  {
    id: 'res-bv4',
    guestName: 'Mariana Menezes',
    checkIn: '2026-04-18',
    checkOut: '2026-04-21',
    totalValue: 4200,
    signalValue: 2100,
    guestsCount: 12,
    origin: 'Booking.com',
    status: 'Confirmada',
    notes: 'Check-in antecipado às 10h combinado com o caseiro.'
  },
  {
    id: 'res-bv5',
    guestName: 'Ricardo Pontes',
    checkIn: '2026-05-02',
    checkOut: '2026-05-04',
    totalValue: 1900,
    signalValue: 0,
    guestsCount: 4,
    origin: 'Google Search',
    status: 'Confirmada',
    notes: 'Aguardando compensação do PIX do sinal combinado.'
  },
  {
    id: 'res-bv6',
    guestName: 'Beatriz Vasconcellos',
    checkIn: '2026-05-15',
    checkOut: '2026-05-18',
    totalValue: 2500,
    signalValue: 2500,
    guestsCount: 6,
    origin: 'Instagram',
    status: 'Cancelada',
    notes: 'Infelizmente cancelado por imprevisto profissional de última hora.'
  }
];

// --- BRAND NEW MULTI-RANCHO STORAGE HELPERS ---

const DEFAULT_RANCHOS: Rancho[] = [
  { id: 'palmeiras', name: 'Rancho das Palmeiras' },
  { id: 'bela-vista', name: 'Rancho Bela Vista' }
];

export function getLocalRanchos(): Rancho[] {
  const data = localStorage.getItem('rancho_list');
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      console.error('Error parsing rancho list', e);
    }
  }
  // Initialize default ranchos
  localStorage.setItem('rancho_list', JSON.stringify(DEFAULT_RANCHOS));
  return DEFAULT_RANCHOS;
}

export function saveLocalRanchos(ranchos: Rancho[]): void {
  localStorage.setItem('rancho_list', JSON.stringify(ranchos));
}

export function getActiveRanchoId(): string {
  const id = localStorage.getItem('rancho_active_id');
  if (id) return id;
  
  // Default to the first rancho in our list (e.g., 'palmeiras')
  const list = getLocalRanchos();
  const defaultId = list.length > 0 ? list[0].id : 'palmeiras';
  localStorage.setItem('rancho_active_id', defaultId);
  return defaultId;
}

export function setActiveRanchoId(id: string): void {
  localStorage.setItem('rancho_active_id', id);
}

export function getLocalReservationsForRancho(ranchoId: string): Reservation[] {
  const storageKey = `rancho_reservations_${ranchoId}`;
  const data = localStorage.getItem(storageKey);
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      console.error(`Error parsing reservations for rancho ${ranchoId}`, e);
    }
  }

  // Fallback / First setup migration
  if (ranchoId === 'palmeiras') {
    // Check if there is existing old style data to migrate
    const oldData = localStorage.getItem('rancho_reservations');
    if (oldData) {
      try {
        const parsed = JSON.parse(oldData);
        // Save to new key to persist and return
        localStorage.setItem(storageKey, oldData);
        return parsed;
      } catch (e) {
        // ignore
      }
    }
    // Seed and return Palmeiras Default
    localStorage.setItem(storageKey, JSON.stringify(INITIAL_RESERVATIONS));
    return INITIAL_RESERVATIONS;
  }

  if (ranchoId === 'bela-vista') {
    // Seed and return Bela Vista default data
    localStorage.setItem(storageKey, JSON.stringify(INITIAL_RESERVATIONS_BELA_VISTA));
    return INITIAL_RESERVATIONS_BELA_VISTA;
  }

  // Otherwise, it is a newly created Rancho, which starts with a clean slate
  return [];
}

export function saveLocalReservationsForRancho(ranchoId: string, reservations: Reservation[]): void {
  localStorage.setItem(`rancho_reservations_${ranchoId}`, JSON.stringify(reservations));
  
  // Keep legacy key synchronous if we are on Palmeiras to maintain backward compatibility if accessed elsewhere
  if (ranchoId === 'palmeiras') {
    localStorage.setItem('rancho_reservations', JSON.stringify(reservations));
  }
}

// Keep older signatures for fallback/no-breaking compatibility
export function getLocalReservations(): Reservation[] {
  const activeId = getActiveRanchoId();
  return getLocalReservationsForRancho(activeId);
}

export function saveLocalReservations(reservations: Reservation[]): void {
  const activeId = getActiveRanchoId();
  saveLocalReservationsForRancho(activeId, reservations);
}

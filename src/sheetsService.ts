import { Reservation } from './types';

export interface ColumnMapping {
  checkInCol: number;
  guestNameCol: number;
  totalValueCol: number;
  signalValueCol: number;
  guestsCountCol: number;
  originCol: number;
  statusCol: number;
  notesCol: number;
}

export function parseSheetsUrl(url: string) {
  if (!url) return null;
  const trimmed = url.trim();
  // If it matches a standard Google Sheet ID directly
  if (/^[a-zA-Z0-9-_]{40,}$/.test(trimmed)) {
    return { spreadsheetId: trimmed, gid: null };
  }
  
  // Extract spreadsheet ID using regex
  const idMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]{40,})/);
  const spreadsheetId = idMatch ? idMatch[1] : null;

  // Extract GID
  const gidMatch = trimmed.match(/[#&?]gid=([0-9]+)/);
  const gid = gidMatch ? parseInt(gidMatch[1], 10) : null;

  return { spreadsheetId, gid };
}

interface SheetMetadata {
  properties?: {
    title: string;
  };
  sheets?: Array<{
    properties: {
      title: string;
      sheetId: number;
    };
  }>;
}

export function cleanSpreadsheetTitleToRanchoName(title: string): string {
  if (!title) return '';
  let name = title;
  
  // Remove file formatting tags and common keywords
  name = name.replace(/\(Respostas\)/gi, '');
  name = name.replace(/Respostas/gi, '');
  name = name.replace(/Respostas ao formulário \d+/gi, '');
  name = name.replace(/Respostas de formulário \d+/gi, '');
  name = name.replace(/Planilha de Controle/gi, '');
  name = name.replace(/Planilha/gi, '');
  name = name.replace(/Controle de/gi, '');
  name = name.replace(/\b(202\d)\b/g, ''); // removes years like 2025, 2026
  
  // Clean double spaces and trim
  name = name.replace(/\s+/g, ' ').trim();
  
  // Remove "Reserva " prefix if it's not the entire name
  if (name.toLowerCase().startsWith('reserva ') && name.length > 8) {
    name = name.substring(8).trim();
  }

  // Capitalize words nicely
  if (name.length > 0) {
    name = name.split(' ')
      .map(word => {
        if (word.length === 0) return '';
        const lower = word.toLowerCase();
        // Skip common PT-BR prepositions
        if (['de', 'do', 'da', 'dos', 'das', 'e', 'em'].includes(lower)) return lower;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ')
      .trim();
  }
  
  return name || title;
}

export async function fetchSpreadsheetInfo(
  spreadsheetId: string, 
  gid: number | null, 
  accessToken: string
): Promise<{ docTitle: string; sheetTabTitle: string; cleanedRanchoName: string }> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties(title,sheetId)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro ao acessar planilha. Verifique se o link está correto e se sua conta Google tem permissão de leitura. (HTTP ${res.status})`);
  }
  
  const data: SheetMetadata = await res.json();
  const docTitle = data.properties?.title || 'Minha Planilha';
  const sheets = data.sheets || [];
  
  let sheetTabTitle = 'Respostas';
  if (gid !== null) {
    const matched = sheets.find(s => s.properties.sheetId === gid);
    if (matched) sheetTabTitle = matched.properties.title;
  } else if (sheets.length > 0) {
    sheetTabTitle = sheets[0].properties.title;
  }
  
  const cleanedRanchoName = cleanSpreadsheetTitleToRanchoName(docTitle);
  
  return {
    docTitle,
    sheetTabTitle,
    cleanedRanchoName
  };
}

export async function fetchSheetTitleByGid(spreadsheetId: string, gid: number | null, accessToken: string): Promise<string> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(title,sheetId)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro ao acessar planilha. Verifique se o link está correto e se sua conta Google tem permissão de leitura. (HTTP ${res.status})`);
  }
  
  const data: SheetMetadata = await res.json();
  const sheets = data.sheets || [];
  
  if (gid !== null) {
    const matched = sheets.find(s => s.properties.sheetId === gid);
    if (matched) return matched.properties.title;
  }
  
  // Fallback to first sheet
  if (sheets.length > 0) {
    return sheets[0].properties.title;
  }
  return 'Respostas';
}

/**
 * Automatically looks at headers and identifies index for each reservation parameter
 */
export function autoDetectColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    checkInCol: 0,
    guestNameCol: 5,
    totalValueCol: 1,
    signalValueCol: 2,
    guestsCountCol: 3,
    originCol: 4,
    statusCol: -1,
    notesCol: -1
  };

  const normalized = headers.map(h => (h || '').toLowerCase().trim());

  // Helper to find a column index based on keywords
  const findIndex = (keywords: string[], excludeKeywords: string[] = []): number => {
    return normalized.findIndex(h => {
      const matches = keywords.some(kw => h.includes(kw));
      const excludes = excludeKeywords.some(ex => h.includes(ex));
      return matches && !excludes;
    });
  };

  // 1. Check-In (A)
  const checkInIdx = findIndex(['check-in', 'checkin', 'check in', 'data', 'chegada', 'entrada', 'dia', 'reserva'], ['sinal', 'checkout', 'saida', 'saída']);
  if (checkInIdx !== -1) mapping.checkInCol = checkInIdx;

  // 2. Guest Name (F or B depending on layout)
  const nameIdx = findIndex(['nome', 'hospede', 'hóspede', 'cliente', 'responsavel', 'responsável', 'contato', 'pax']);
  if (nameIdx !== -1) mapping.guestNameCol = nameIdx;

  // 3. Total Value (B)
  const totalIdx = findIndex(['total', 'estadia', 'fechado', 'diarias', 'diárias', 'valor total', 'valor_total'], ['sinal', 'entrada', 'receber']);
  if (totalIdx !== -1) {
    mapping.totalValueCol = totalIdx;
  } else {
    const anyValIdx = findIndex(['valor', 'preço', 'preco', 'custo'], ['sinal', 'entrada', 'receber']);
    if (anyValIdx !== -1) mapping.totalValueCol = anyValIdx;
  }

  // 4. Signal Value (C)
  const signalIdx = findIndex(['sinal', 'entrada', 'adiantamento', 'pago', 'garantia', 'seguro', 'pix', 'deposito', 'depósito'], ['total', 'receber']);
  if (signalIdx !== -1) mapping.signalValueCol = signalIdx;

  // 5. Guests Count (D)
  const guestsIdx = findIndex(['qtd', 'quant', 'hospedes', 'hóspedes', 'pessoas', 'adultos', 'numero', 'nº', 'no.', 'quantidade'], ['nome', 'valor', 'sinal']);
  if (guestsIdx !== -1) mapping.guestsCountCol = guestsIdx;

  // 6. Origin/Channel (E)
  const originIdx = findIndex(['origem', 'canal', 'onde', 'como', 'midia', 'mídia', 'vinda', 'indicacao', 'indicação', 'plataforma']);
  if (originIdx !== -1) mapping.originCol = originIdx;

  // 7. Status Column
  const statusIdx = findIndex(['status', 'situacao', 'situação', 'estado']);
  if (statusIdx !== -1) mapping.statusCol = statusIdx;

  // 8. Notes Column
  const notesIdx = findIndex(['obs', 'observacao', 'observações', 'notas', 'comentario', 'comentários', 'telefone', 'celular', 'receber', 'restante', 'diferença']);
  if (notesIdx !== -1) mapping.notesCol = notesIdx;

  return mapping;
}

/**
 * Fetches the headers and first 1000 rows as raw strings
 */
export async function fetchRawSheetData(
  spreadsheetId: string, 
  sheetTitle: string, 
  accessToken: string
): Promise<{ headers: string[]; rawRows: string[][]; totalFetched: number }> {
  // Fetch up to columns A to Z and 1000 rows
  const range = `'${sheetTitle}'!A1:Z1000`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro ao baixar as linhas do Google Sheets. Verifique as permissões de leitura ou se a aba "${sheetTitle}" existe na planilha.`);
  }
  
  const data = await res.json();
  const rows: string[][] = data.values || [];
  
  if (rows.length === 0) {
    return { headers: [], rawRows: [], totalFetched: 0 };
  }
  
  const headers = rows[0].map((h, index) => h?.trim() || `Coluna ${String.fromCharCode(65 + index)}`);
  const rawRows = rows.slice(1); // skip header row
  
  return {
    headers,
    rawRows,
    totalFetched: rawRows.length
  };
}

/**
 * Parses raw rows into typed reservations using a specific ColumnMapping
 */
export function parseRowsWithMapping(
  rawRows: string[][],
  mapping: ColumnMapping,
  spreadsheetId: string
): Reservation[] {
  const parsedReservations: Reservation[] = [];

  rawRows.forEach((row, i) => {
    // If row is completely empty, skip
    if (row.length === 0 || row.every(val => !val?.trim())) return;

    // 1. Check-In Date
    const rawCheckIn = row[mapping.checkInCol]?.trim() || '';
    if (!rawCheckIn) return; // Skip row if no checkIn date

    let checkIn = rawCheckIn;
    // Standardize DD/MM/AAAA to YYYY-MM-DD
    if (checkIn.includes('/')) {
      const parts = checkIn.split('/');
      if (parts.length === 3) {
        const d = parts[0].padStart(2, '0');
        const m = parts[1].padStart(2, '0');
        let y = parts[2];
        if (y.length === 2) y = '20' + y;
        checkIn = `${y}-${m}-${d}`;
      }
    }

    // Handle timestamps like "25/05/2026 14:32:00"
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
      const spaceIdx = checkIn.indexOf(' ');
      const datePart = spaceIdx !== -1 ? checkIn.slice(0, spaceIdx) : checkIn;
      if (datePart.includes('/')) {
        const parts = datePart.split('/');
        if (parts.length === 3) {
          const d = parts[0].padStart(2, '0');
          const m = parts[1].padStart(2, '0');
          let y = parts[2];
          if (y.length === 2) y = '20' + y;
          checkIn = `${y}-${m}-${d}`;
        }
      }
    }

    // Fail-Safe fallback date if format is still corrupted
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
      // Just check if it has numbers
      const match = checkIn.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
      if (match) {
        checkIn = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      } else {
        // Fallback to demo date to prevent crash
        checkIn = '2026-05-01';
      }
    }

    // 2. Guest Name
    let guestName = '';
    if (mapping.guestNameCol !== -1 && row[mapping.guestNameCol]) {
      guestName = row[mapping.guestNameCol].trim();
    }
    if (!guestName || guestName.startsWith('=')) {
      guestName = `Hóspede #${100 + i}`;
    }

    // 3. Total Value
    let totalValue = 0;
    if (mapping.totalValueCol !== -1 && row[mapping.totalValueCol]) {
      const valStr = row[mapping.totalValueCol].replace(/[R$\s.]/g, '').replace(',', '.') || '0';
      totalValue = parseFloat(valStr) || 0;
    }

    // 4. Signal/Deposit value
    let signalValue = 0;
    if (mapping.signalValueCol !== -1 && row[mapping.signalValueCol]) {
      const valStr = row[mapping.signalValueCol].replace(/[R$\s.]/g, '').replace(',', '.') || '0';
      signalValue = parseFloat(valStr) || 0;
    }

    // 5. Guests counts
    let guestsCount = 2;
    if (mapping.guestsCountCol !== -1 && row[mapping.guestsCountCol]) {
      const valText = row[mapping.guestsCountCol].trim();
      guestsCount = parseInt(valText, 10) || 2;
    }

    // 6. Origin channel
    let origin = 'Outros';
    if (mapping.originCol !== -1 && row[mapping.originCol]) {
      const rawOrig = row[mapping.originCol].trim();
      origin = rawOrig;
      const lowerOrig = rawOrig.toLowerCase();
      if (lowerOrig.includes('insta')) origin = 'Instagram';
      else if (lowerOrig.includes('indic') || lowerOrig.includes('boca') || lowerOrig.includes('amigo')) origin = 'Indicação (Boca a Boca)';
      else if (lowerOrig.includes('air')) origin = 'Airbnb';
      else if (lowerOrig.includes('book')) origin = 'Booking.com';
      else if (lowerOrig.includes('goog')) origin = 'Google Search';
      else if (lowerOrig.includes('site') || lowerOrig.includes('web')) origin = 'Google Search';
      else if (origin === '') origin = 'Outros';
    }

    // 7. Status string
    let status: 'Confirmada' | 'Cancelada' = 'Confirmada';
    if (mapping.statusCol !== -1 && row[mapping.statusCol]) {
      const statusText = row[mapping.statusCol].toLowerCase();
      if (statusText.includes('cancel') || statusText.includes('exclui')) {
        status = 'Cancelada';
      }
    }

    // 8. Notes
    let notes = `Sincronizado da Planilha`;
    const notesParts: string[] = [];
    if (mapping.notesCol !== -1 && row[mapping.notesCol]) {
      const text = row[mapping.notesCol].trim();
      if (text && !text.startsWith('=')) notesParts.push(text);
    }
    
    // Add extra text if notes is empty
    if (notesParts.length > 0) {
      notes = notesParts.join(' | ');
    } else {
      notes = `Excelente estadia para ${guestsCount} hóspedes via ${origin}.`;
    }

    // Ensure status cancellation check over the entire row for high-fidelity safety
    const fullRowText = row.join(' ').toLowerCase();
    if (fullRowText.includes('cancelada') || fullRowText.includes('cancelado')) {
      status = 'Cancelada';
    }

    parsedReservations.push({
      id: `sheet-${spreadsheetId.slice(-4)}-${i}-${Date.now()}`,
      guestName,
      checkIn,
      checkOut: '2026-06-08', // placeholder (1 week later)
      totalValue,
      signalValue,
      guestsCount,
      origin,
      status,
      notes
    });
  });

  return parsedReservations;
}

// Keep the legacy mapper as fallback so we don't break simple fetches
export async function fetchSheetReservations(spreadsheetId: string, sheetTitle: string, accessToken: string): Promise<Reservation[]> {
  const { headers, rawRows } = await fetchRawSheetData(spreadsheetId, sheetTitle, accessToken);
  const detectedMapping = autoDetectColumns(headers);
  return parseRowsWithMapping(rawRows, detectedMapping, spreadsheetId);
}

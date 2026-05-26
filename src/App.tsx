import React, { useState, useMemo, useEffect } from 'react';
import { 
  TrendingUp, 
  Wallet, 
  Clock, 
  Users2, 
  CalendarDays, 
  Plus, 
  Search, 
  Copy, 
  Check, 
  Download, 
  Upload, 
  Trash2, 
  Edit, 
  HelpCircle, 
  RefreshCw, 
  FileSpreadsheet, 
  X, 
  AlertCircle,
  Filter,
  CheckCircle2,
  XCircle,
  Info,
  Database
} from 'lucide-react';
import { User } from 'firebase/auth';
import { Reservation, MarketingOrigin, Rancho } from './types';
import { 
  getLocalReservations, 
  saveLocalReservations, 
  getLocalRanchos, 
  saveLocalRanchos, 
  getActiveRanchoId, 
  setActiveRanchoId, 
  getLocalReservationsForRancho, 
  saveLocalReservationsForRancho 
} from './mockData';
import { SHEETS_FORMULAS, GOOGLE_SHEETS_RECOMMENDED_COLS } from './sheetsFormulas';
import { 
  formatCurrency, 
  formatDate, 
  MONTH_NAMES, 
  calculateMetrics, 
  getMonthlyProgress, 
  parseSpreadsheetPaste, 
  convertToCSV 
} from './utils';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  getAccessToken 
} from './googleAuth';
import { 
  parseSheetsUrl, 
  fetchSheetTitleByGid, 
  fetchSheetReservations,
  fetchRawSheetData,
  parseRowsWithMapping,
  autoDetectColumns,
  ColumnMapping,
  fetchSpreadsheetInfo
} from './sheetsService';
import {
  isSupabaseConfigured,
  dbFetchRanchos,
  dbSaveRancho,
  dbDeleteRancho,
  dbFetchReservations,
  dbSaveReservations,
  dbPushLocalDataToCloud,
  SUPABASE_SQL_SCHEMA
} from './supabaseClient';


export default function App() {
  // --- MULTI-RANCHO & CORE RESERVATIONS STATE ---
  const [ranchos, setRanchos] = useState<Rancho[]>([]);
  const [activeRanchoId, setActiveRanchoIdState] = useState<string>('');
  const [reservations, setReservations] = useState<Reservation[]>([]);

  // --- DATABASE / SUPABASE STATE ---
  const [isSupabaseActive, setIsSupabaseActive] = useState<boolean>(isSupabaseConfigured());
  const [supabaseSyncError, setSupabaseSyncError] = useState<string>('');
  const [isSyncingWithSupabase, setIsSyncingWithSupabase] = useState<boolean>(false);
  const [showSupabaseSettings, setShowSupabaseSettings] = useState<boolean>(false);


  // --- GOOGLE WORKSPACE / AUTOSYNC STATE ---
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [sheetSyncError, setSheetSyncError] = useState('');
  const [sheetSyncSuccess, setSheetSyncSuccess] = useState('');

  // Configuração interativa de colunas da planilha do usuário
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [fetchedRawRows, setFetchedRawRows] = useState<string[][]>([]);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping | null>(null);
  const [showMappingPanel, setShowMappingPanel] = useState<boolean>(false);
  const [activeSpreadsheetId, setActiveSpreadsheetId] = useState<string>('');
  const [activeSheetTitle, setActiveSheetTitle] = useState<string>('');
  const [detectedRanchoName, setDetectedRanchoName] = useState<string>('');
  const [shouldAutoRenameRancho, setShouldAutoRenameRancho] = useState<boolean>(true);

  // Track temporary local input for current sheetUrl
  const [tempSheetUrl, setTempSheetUrl] = useState('');

  // Keep tempSheetUrl synced with active rancho
  const activeRancho = ranchos.find(r => r.id === activeRanchoId);
  useEffect(() => {
    if (activeRancho) {
      setTempSheetUrl(activeRancho.sheetUrl || '');
      setSheetSyncError('');
      setSheetSyncSuccess('');
    }
  }, [activeRanchoId, ranchos]);

  // Sync Google auth
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    try {
      setSheetSyncError('');
      const result = await googleSignIn();
      if (result) {
        setGoogleUser(result.user);
        setGoogleToken(result.accessToken);
      }
    } catch (err: any) {
      console.error(err);
      setSheetSyncError('Falha ao autenticar com a Conta Google.');
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await logout();
      setGoogleUser(null);
      setGoogleToken(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateSheetUrl = async (url: string) => {
    const newList = ranchos.map(r => r.id === activeRanchoId ? { ...r, sheetUrl: url } : r);
    setRanchos(newList);
    saveLocalRanchos(newList);

    const changedRancho = newList.find(r => r.id === activeRanchoId);
    if (changedRancho && isSupabaseConfigured() && isSupabaseActive) {
      try {
        await dbSaveRancho(changedRancho);
      } catch (err: any) {
        console.error('Erro ao salvar URL da planilha no Supabase:', err);
      }
    }
  };

  const handleSyncGoogleSheet = async () => {
    if (!activeRancho) return;
    const urlToUse = tempSheetUrl.trim();
    if (!urlToUse) {
      setSheetSyncError('Por favor, informe a URL ou ID de uma planilha antes de sincronizar.');
      return;
    }

    if (!googleToken) {
      setSheetSyncError('Você precisa fazer login com sua Conta Google primeiro.');
      return;
    }

    setIsSyncingSheet(true);
    setSheetSyncError('');
    setSheetSyncSuccess('');
    setShowMappingPanel(false);

    try {
      const parsedInfo = parseSheetsUrl(urlToUse);
      if (!parsedInfo || !parsedInfo.spreadsheetId) {
        throw new Error('URL ou ID de planilha inválida. Use um formato como: https://docs.google.com/spreadsheets/d/.../edit#gid=...');
      }

      const { spreadsheetId, gid } = parsedInfo;
      
      // Save sheetUrl immediately to ranchos
      handleUpdateSheetUrl(urlToUse);

      const { docTitle, sheetTabTitle, cleanedRanchoName } = await fetchSpreadsheetInfo(spreadsheetId, gid, googleToken);
      
      // 1. Fetch headers and raw rows
      const { headers, rawRows } = await fetchRawSheetData(spreadsheetId, sheetTabTitle, googleToken);
      
      if (headers.length === 0) {
        throw new Error('A planilha retornou vazia ou suas linhas não puderam ser lidas.');
      }

      setDetectedHeaders(headers);
      setFetchedRawRows(rawRows);
      setActiveSpreadsheetId(spreadsheetId);
      setActiveSheetTitle(sheetTabTitle);
      setDetectedRanchoName(cleanedRanchoName);

      // 2. Load existing mapping or auto-detect
      const mapping: ColumnMapping = (activeRancho ? activeRancho.mapping : null) || autoDetectColumns(headers);
      setColumnMapping(mapping);
      setShowMappingPanel(true);

      setSheetSyncSuccess(`Sucesso! Carregamos as colunas da aba "${sheetTabTitle}". O Rancho detectado foi: "${cleanedRanchoName}". Confirme as informações abaixo.`);
    } catch (err: any) {
      console.error(err);
      setSheetSyncError(err.message || 'Erro inesperado ao sincronizar com o Google Sheets.');
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleConfirmMappingAndImport = (customMapping: ColumnMapping) => {
    if (!activeSpreadsheetId || !fetchedRawRows || fetchedRawRows.length === 0) {
      setSheetSyncError('Nenhum dado pendente para importar. Tente carregar a planilha novamente.');
      return;
    }

    try {
      // 3. Parse with custom mapping
      const parsed = parseRowsWithMapping(fetchedRawRows, customMapping, activeSpreadsheetId);
      
      if (parsed.length === 0) {
        throw new Error('Nenhuma reserva válida pôde ser importada com esse mapeamento de colunas. Verifique se a coluna de data ("Check-in") foi mapeada corretamente ou está preenchida na planilha.');
      }

      // Save mapping metadata onto the active rancho to keep it stored for future syncs, plus auto-rename
      const newList = ranchos.map(r => {
        if (r.id === activeRanchoId) {
          const updated = { ...r, mapping: customMapping };
          if (shouldAutoRenameRancho && detectedRanchoName) {
            updated.name = detectedRanchoName;
          }
          return updated;
        }
        return r;
      });
      setRanchos(newList);
      saveLocalRanchos(newList);

      const updatedRancho = newList.find(r => r.id === activeRanchoId);
      if (updatedRancho && isSupabaseConfigured() && isSupabaseActive) {
        dbSaveRancho(updatedRancho).catch(e => {
          console.error("Erro ao sincronizar mapeamento de colunas no Supabase:", e);
        });
      }

      // Replace existing reservations after double confirming
      const ranchName = (shouldAutoRenameRancho && detectedRanchoName) ? detectedRanchoName : (activeRancho?.name || 'Rancho');
      const proceed = window.confirm(`Localizadas ${parsed.length} reservas válidas prontas para serem sincronizadas do "${ranchName}". Deseja substituir os dados atuais para atualizar o dashboard?`);
      if (!proceed) return;

      persistReservations(parsed);
      setSheetSyncSuccess(`Sucesso! ${parsed.length} reservas sincronizadas perfeitamente da sua planilha do Google Sheets.`);
      setShowMappingPanel(false);
      
      // Clean up states
      setFetchedRawRows([]);
      setDetectedHeaders([]);
    } catch (err: any) {
      console.error(err);
      setSheetSyncError(err.message || 'Falha ao processar colunas selecionadas.');
    }
  };
  
  // Load initial multi-rancho and reservation data (Database Connected)
  const loadInitialData = async () => {
    setIsSyncingWithSupabase(true);
    setSupabaseSyncError('');
    try {
      if (isSupabaseConfigured()) {
        const cloudRanchos = await dbFetchRanchos();
        
        // If first launch after configuration, cloud is empty but local might have data, so let's populate it
        if (cloudRanchos.length === 0) {
          const localList = getLocalRanchos();
          if (localList.length > 0) {
            // Push local data nicely as an automatic seed!
            await dbPushLocalDataToCloud(localList, getLocalReservationsForRancho);
            const reFetched = await dbFetchRanchos();
            setRanchos(reFetched);
            saveLocalRanchos(reFetched);
          } else {
            setRanchos([]);
          }
        } else {
          setRanchos(cloudRanchos);
          saveLocalRanchos(cloudRanchos);
        }

        const freshRanchos = cloudRanchos.length > 0 ? cloudRanchos : getLocalRanchos();
        let activeId = getActiveRanchoId();
        
        if (!freshRanchos.some(r => r.id === activeId) && freshRanchos.length > 0) {
          activeId = freshRanchos[0].id;
          setActiveRanchoId(activeId);
        }
        
        setActiveRanchoIdState(activeId);

        if (activeId) {
          const cloudReservations = await dbFetchReservations(activeId);
          setReservations(cloudReservations);
          saveLocalReservationsForRancho(activeId, cloudReservations);
        }
        setIsSupabaseActive(true);
      } else {
        // Fallback or Standard Local Storage load
        const list = getLocalRanchos();
        const activeId = getActiveRanchoId();
        setRanchos(list);
        setActiveRanchoIdState(activeId);
        setReservations(getLocalReservationsForRancho(activeId));
        setIsSupabaseActive(false);
      }
    } catch (err: any) {
      console.error('Erro ao inicializar com Supabase. Inicializando usando cache local:', err);
      setSupabaseSyncError(`Planilhas e dados ativos funcionando de forma offline. Execute as instruções abaixo para ativar o banco em nuvem do Supabase.`);
      
      // Load standard local fallback cache so the user can continue using the dashboard flawlessly
      const list = getLocalRanchos();
      const activeId = getActiveRanchoId();
      setRanchos(list);
      setActiveRanchoIdState(activeId);
      setReservations(getLocalReservationsForRancho(activeId));
    } finally {
      setIsSyncingWithSupabase(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleSwitchRancho = async (id: string) => {
    setActiveRanchoId(id);
    setActiveRanchoIdState(id);
    
    // Optimistic loading: set local cache first so it feels instant
    const localCache = getLocalReservationsForRancho(id);
    setReservations(localCache);

    if (isSupabaseConfigured() && isSupabaseActive) {
      try {
        const cloudReservations = await dbFetchReservations(id);
        setReservations(cloudReservations);
        saveLocalReservationsForRancho(id, cloudReservations);
      } catch (err: any) {
        console.error('Erro ao baixar reservas do Supabase para o rancho:', err);
      }
    }
  };

  const persistReservations = async (newReservations: Reservation[]) => {
    // 1. Keep UI responsive and saved offline
    setReservations(newReservations);
    saveLocalReservationsForRancho(activeRanchoId, newReservations);

    // 2. Sync asynchronously to database
    if (isSupabaseConfigured() && isSupabaseActive) {
      try {
        await dbSaveReservations(activeRanchoId, newReservations);
      } catch (err: any) {
        console.error('Erro de sincronização de reservas com Supabase:', err);
        setSupabaseSyncError(`As alterações foram salvas somente no seu navegador. Erro de sincronização com a nuvem: ${err.message}`);
      }
    }
  };


  const handleCreateRancho = async (name: string) => {
    if (!name.trim()) return;
    const newId = `rancho-${Date.now()}`;
    const newRancho: Rancho = { id: newId, name: name.trim() };
    const newList = [...ranchos, newRancho];
    setRanchos(newList);
    saveLocalRanchos(newList);

    if (isSupabaseConfigured() && isSupabaseActive) {
      try {
        await dbSaveRancho(newRancho);
      } catch (err: any) {
        console.error('Erro ao salvar novo rancho no Supabase:', err);
        setSupabaseSyncError(`Falha ao registrar novo rancho no Supabase: ${err.message}`);
      }
    }

    handleSwitchRancho(newId);
  };

  const handleRenameActiveRancho = async (newName: string) => {
    if (!newName.trim()) return;
    const newList = ranchos.map(r => r.id === activeRanchoId ? { ...r, name: newName.trim() } : r);
    setRanchos(newList);
    saveLocalRanchos(newList);

    const changedRancho = newList.find(r => r.id === activeRanchoId);
    if (changedRancho && isSupabaseConfigured() && isSupabaseActive) {
      try {
        await dbSaveRancho(changedRancho);
      } catch (err: any) {
        console.error('Erro ao renomear rancho no Supabase:', err);
        setSupabaseSyncError(`Falha ao renomear rancho no Supabase: ${err.message}`);
      }
    }
  };

  const handleDeleteRancho = async (id: string, name: string) => {
    if (ranchos.length <= 1) {
      alert('Você precisa ter pelo menos um Rancho cadastrado para gerenciar.');
      return;
    }
    if (confirm(`Tem certeza absoluta de que deseja excluir o "${name}"? Todas as suas reservas associadas a este rancho serão deletadas do navegador permanentemente!`)) {
      const newList = ranchos.filter(r => r.id !== id);
      setRanchos(newList);
      saveLocalRanchos(newList);
      
      // Clear specific rancho reservations storage
      localStorage.removeItem(`rancho_reservations_${id}`);
      
      if (isSupabaseConfigured() && isSupabaseActive) {
        try {
          await dbDeleteRancho(id);
        } catch (err: any) {
          console.error('Erro ao deletar rancho do Supabase:', err);
          setSupabaseSyncError(`Falha ao excluir rancho no Supabase: ${err.message}`);
        }
      }

      // Auto-switch to another rancho
      if (activeRanchoId === id) {
        handleSwitchRancho(newList[0].id);
      }
    }
  };

  // --- FILTERS STATE ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<string>('all'); // 'all' or '1'-'12'
  const [selectedOrigin, setSelectedOrigin] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all'); // 'all', 'Confirmada', 'Cancelada'
  const [paymentFilter, setPaymentFilter] = useState<string>('all'); // 'all', 'pago', 'sinal_pago', 'pendente'

  // --- INTERMEDIARY UI STATE ---
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [activeTab, setActiveTab] = useState<'painel' | 'formulas' | 'importar'>('painel');
  const [copiedFormulaId, setCopiedFormulaId] = useState<string | null>(null);
  
  // Paste import state
  const [pasteText, setPasteText] = useState('');
  const [importStatus, setImportStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({ type: 'idle', message: '' });

  // Tooltip details for hover in monthly progression chart
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  // --- ACTION FORM STATE (Unifies Add/Edit) ---
  const [formName, setFormName] = useState('');
  const [formCheckIn, setFormCheckIn] = useState('');
  const [formCheckOut, setFormCheckOut] = useState('');
  const [formTotalValue, setFormTotalValue] = useState<number | ''>('');
  const [formSignalValue, setFormSignalValue] = useState<number | ''>('');
  const [formGuests, setFormGuests] = useState<number>(2);
  const [formOrigin, setFormOrigin] = useState<string>('Instagram');
  const [formStatus, setFormStatus] = useState<'Confirmada' | 'Cancelada'>('Confirmada');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');

  // --- OPEN FORM HELPERS ---
  const openAddModal = () => {
    // Current date for default check-in
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 3);
    const checkoutDate = nextWeek.toISOString().split('T')[0];

    setFormName('');
    setFormCheckIn(today);
    setFormCheckOut(checkoutDate);
    setFormTotalValue('');
    setFormSignalValue('');
    setFormGuests(2);
    setFormOrigin('Instagram');
    setFormStatus('Confirmada');
    setFormNotes('');
    setFormError('');
    setEditingReservation(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (r: Reservation) => {
    setFormName(r.guestName);
    setFormCheckIn(r.checkIn);
    setFormCheckOut(r.checkOut);
    setFormTotalValue(r.totalValue);
    setFormSignalValue(r.signalValue);
    setFormGuests(r.guestsCount);
    setFormOrigin(r.origin);
    setFormStatus(r.status);
    setFormNotes(r.notes || '');
    setFormError('');
    setEditingReservation(r);
    setIsAddModalOpen(true);
  };

  // --- SAVE FORM ACTION ---
  const handleSaveReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Por favor, informe o nome do hóspede.');
      return;
    }
    if (!formCheckIn || !formCheckOut) {
      setFormError('Por favor, informe as datas de check-in e check-out.');
      return;
    }
    if (new Date(formCheckIn) > new Date(formCheckOut)) {
      setFormError('A data de Check-out não pode ser anterior à data de Check-in.');
      return;
    }
    if (formTotalValue === '' || formTotalValue < 0) {
      setFormError('Por favor, digite um valor de estadia válido.');
      return;
    }
    const signal = formSignalValue === '' ? 0 : formSignalValue;
    if (signal < 0) {
      setFormError('O sinal não pode ser negativo.');
      return;
    }
    if (signal > formTotalValue) {
      setFormError('O sinal não pode exceder o valor total da estadia.');
      return;
    }

    const reservationData: Reservation = {
      id: editingReservation ? editingReservation.id : `res-${Date.now()}`,
      guestName: formName.trim(),
      checkIn: formCheckIn,
      checkOut: formCheckOut,
      totalValue: Number(formTotalValue),
      signalValue: Number(signal),
      guestsCount: Number(formGuests),
      origin: formOrigin,
      status: formStatus,
      notes: formNotes.trim()
    };

    let updatedList: Reservation[];
    if (editingReservation) {
      updatedList = reservations.map(r => r.id === editingReservation.id ? reservationData : r);
    } else {
      updatedList = [reservationData, ...reservations];
    }

    persistReservations(updatedList);
    setIsAddModalOpen(false);
  };

  const handleDeleteReservation = (id: string, name: string) => {
    if (confirm(`Tem certeza de que deseja excluir a reserva de ${name}?`)) {
      persistReservations(reservations.filter(r => r.id !== id));
    }
  };

  // Reset to default mock bookings
  const handleResetData = () => {
    if (confirm('Deseja restaurar as reservas de demonstração originais deste Rancho? Isso sobrescreverá as alterações atuais.')) {
      localStorage.removeItem(`rancho_reservations_${activeRanchoId}`);
      if (activeRanchoId === 'palmeiras') {
        localStorage.removeItem('rancho_reservations'); // Clear legacy backup if any
      }
      setReservations(getLocalReservationsForRancho(activeRanchoId));
    }
  };

  // --- EXTRACT CALCULATED FIELDS FOR FORM IN REALTIME ---
  const formAReceber = useMemo(() => {
    const total = formTotalValue === '' ? 0 : Number(formTotalValue);
    const signal = formSignalValue === '' ? 0 : Number(formSignalValue);
    return Math.max(0, total - signal);
  }, [formTotalValue, formSignalValue]);

  // --- FILTERED RESERVATIONS & SEGREGATED DATA ---
  const filteredReservations = useMemo(() => {
    return reservations.filter(r => {
      // 1. Text Search query
      const matchesSearch = 
        r.guestName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.origin.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.notes && r.notes.toLowerCase().includes(searchQuery.toLowerCase()));
      
      // 2. Month selection
      let matchesMonth = true;
      if (selectedMonth !== 'all') {
        const checkInMonth = parseInt(r.checkIn.split('-')[1], 10);
        matchesMonth = checkInMonth === parseInt(selectedMonth, 10);
      }

      // 3. Channel Origin
      const matchesOrigin = selectedOrigin === 'all' || r.origin === selectedOrigin;

      // 4. Booking Status
      const matchesStatus = selectedStatus === 'all' || r.status === selectedStatus;

      // 5. Payment Balance Category
      let matchesPayment = true;
      if (paymentFilter !== 'all') {
        const remaining = r.totalValue - r.signalValue;
        if (paymentFilter === 'pago') {
          matchesPayment = r.signalValue >= r.totalValue;
        } else if (paymentFilter === 'sinal_pago') {
          matchesPayment = r.signalValue > 0 && r.signalValue < r.totalValue;
        } else if (paymentFilter === 'pendente_total') {
          matchesPayment = r.signalValue === 0 && r.totalValue > 0;
        }
      }

      return matchesSearch && matchesMonth && matchesOrigin && matchesStatus && matchesPayment;
    });
  }, [reservations, searchQuery, selectedMonth, selectedOrigin, selectedStatus, paymentFilter]);

  // --- METRICS BASED ON CHOSEN SELECTION ---
  const metrics = useMemo(() => {
    return calculateMetrics(filteredReservations);
  }, [filteredReservations]);

  // --- PROGRESSION & DISTRIBUTION CHART CALCULATIONS ---
  const monthlyProgress = useMemo(() => {
    return getMonthlyProgress(reservations);
  }, [reservations]);

  const maxBillingInYear = useMemo(() => {
    const maxVal = Math.max(...monthlyProgress.map(m => m.grossBilling), 1000);
    // Round to elegant margin, e.g. next multiple of 5000
    return Math.ceil(maxVal / 5000) * 5000;
  }, [monthlyProgress]);

  const marketingChannelsData = useMemo(() => {
    // Only compile active confirmed bookings for marketing to see real client conversion
    const activeConfirmed = reservations.filter(r => r.status === 'Confirmada');
    const totalCount = activeConfirmed.length;
    
    const countMap: Record<string, number> = {};
    const sumMap: Record<string, number> = {};
    
    activeConfirmed.forEach(r => {
      countMap[r.origin] = (countMap[r.origin] || 0) + 1;
      sumMap[r.origin] = (sumMap[r.origin] || 0) + r.totalValue;
    });

    const channels = ['Instagram', 'Indicação (Boca a Boca)', 'Airbnb', 'Booking.com', 'Google Search', 'Outros'];
    
    return channels.map(channel => {
      const count = countMap[channel] || 0;
      const amount = sumMap[channel] || 0;
      const percent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
      return {
        name: channel,
        count,
        amount,
        percent
      };
    }).sort((a,b) => b.count - a.count); // Rank by order of volume
  }, [reservations]);

  // --- IMPORT PASTE ACTION ---
  const handleImportPaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) {
      setImportStatus({ type: 'error', message: 'Por favor, cole algum dado da planilha antes de confirmar.' });
      return;
    }

    try {
      const parsedData = parseSpreadsheetPaste(pasteText);
      if (parsedData.length === 0) {
        setImportStatus({ 
          type: 'error', 
          message: 'Não encontramos linhas legíveis de dados. Verifique se as colunas estão no formato recomendado ou se separou com TAB/Copiar do Sheets.' 
        });
        return;
      }

      // Convert imports to full Reservations
      const newReservations: Reservation[] = parsedData.map((p, index) => ({
        ...p,
        id: `imported-${Date.now()}-${index}`
      }));

      // Combine with local
      const merged = [...newReservations, ...reservations];
      persistReservations(merged);
      
      setImportStatus({ 
        type: 'success', 
        message: `${newReservations.length} reservas foram lidas e integradas com sucesso ao painel!` 
      });
      setPasteText('');

      // Auto exit importer after 3 seconds
      setTimeout(() => {
        setActiveTab('painel');
        setImportStatus({ type: 'idle', message: '' });
      }, 3000);

    } catch (err) {
      setImportStatus({ type: 'error', message: 'Ocorreu um erro no processador de dados. Verifique a formatação.' });
    }
  };

  // --- EXPORT ACTION ---
  const handleExportCSV = () => {
    const csvContent = convertToCSV(reservations);
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' }); // includes UTF8 BOM for excel
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `rancho_controles_reservas_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- COPY SHEETS FORMULA TRIGGER ---
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFormulaId(id);
    setTimeout(() => setCopiedFormulaId(null), 2500);
  };

  // --- COLORS ASSIGNMENT FOR THE CORE CHANNELS ---
  const getChannelColor = (channel: string) => {
    switch (channel) {
      case 'Instagram': return 'bg-pink-550';
      case 'Indicação (Boca a Boca)': return 'bg-emerald-500';
      case 'Airbnb': return 'bg-rose-500';
      case 'Booking.com': return 'bg-blue-600';
      case 'Google Search': return 'bg-amber-500';
      default: return 'bg-slate-400';
    }
  };

  const getChannelText = (channel: string) => {
    switch (channel) {
      case 'Instagram': return 'text-pink-600';
      case 'Indicação (Boca a Boca)': return 'text-emerald-600';
      case 'Airbnb': return 'text-rose-600';
      case 'Booking.com': return 'text-blue-600';
      case 'Google Search': return 'text-amber-600';
      default: return 'text-slate-500';
    }
  };

  const getChannelPill = (channel: string) => {
    switch (channel) {
      case 'Instagram': return 'bg-pink-50/70 text-pink-700 border border-pink-100';
      case 'Indicação (Boca a Boca)': return 'bg-emerald-50/70 text-emerald-700 border border-emerald-100';
      case 'Airbnb': return 'bg-rose-50/70 text-rose-700 border border-rose-100';
      case 'Booking.com': return 'bg-blue-50/70 text-blue-700 border border-blue-100';
      case 'Google Search': return 'bg-amber-50/70 text-amber-700 border border-amber-100';
      default: return 'bg-slate-50 text-slate-700 border border-slate-200';
    }
  };

  return (
    <div id="rancho-dashboard-app" className="min-h-screen bg-slate-50/70 text-slate-800 font-sans antialiased selection:bg-emerald-500/10 selection:text-emerald-700">
      
      {/* HEADER BAR */}
      <header id="app-header" className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 w-full flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-900 rounded-xl text-white shadow-md shadow-slate-950/20 flex items-center justify-center">
              <FileSpreadsheet id="icon-brand" className="h-6 w-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
                Painel do Rancho <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-100">Gestão & BI</span>
              </h1>
              <p className="text-[11px] text-slate-500 font-light">Transformando respostas do formulário em inteligência e controle de caixa</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="tab-btn-painel"
              onClick={() => setActiveTab('painel')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 flex items-center gap-1.5 border cursor-pointer ${
                activeTab === 'painel' 
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs' 
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              📊 Painel Geral
            </button>
            <button
              id="tab-btn-formulas"
              onClick={() => setActiveTab('formulas')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 flex items-center gap-1.5 border cursor-pointer ${
                activeTab === 'formulas' 
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs' 
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              📑 Copiar Fórmulas Sheets
            </button>
            <button
              id="tab-btn-importar"
              onClick={() => setActiveTab('importar')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 flex items-center gap-1.5 border cursor-pointer ${
                activeTab === 'importar' 
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs' 
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              📥 Importar Planilha
            </button>
            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block"></div>
            <button
              id="btn-fast-new"
              onClick={openAddModal}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm hover:shadow shadow-emerald-600/10 flex items-center gap-1 transition-all duration-200 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Nova Reserva
            </button>
          </div>

        </div>
      </header>

      {/* WORKSPACE AREA */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* MULTI-RANCHO CONTROLLER BAR */}
        <section id="multi-rancho-selector-bar" className="bg-white border border-slate-200/80 rounded-2xl p-4.5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-650 text-white rounded-xl shadow-sm flex items-center justify-center">
              <CalendarDays className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none">Rancho Proprietário Ativo</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              </div>
              <h2 className="text-sm font-extrabold text-slate-900 tracking-tight mt-1 flex items-center gap-2">
                <span>{ranchos.find(r => r.id === activeRanchoId)?.name || 'Carregando...'}</span>
                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {reservations.length} {reservations.length === 1 ? 'reserva' : 'reservas'}
                </span>
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:self-end md:self-auto">
            {/* DROPDOWN SELECTOR */}
            <div className="relative">
              <select
                id="rancho-select-dropdown"
                value={activeRanchoId}
                onChange={(e) => handleSwitchRancho(e.target.value)}
                className="py-2 pl-3 pb-2 pr-8 bg-slate-50 border border-slate-250 hover:bg-slate-100/50 hover:border-slate-350 text-slate-800 text-xs font-bold rounded-xl cursor-pointer focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
              >
                {ranchos.map(rancho => (
                  <option key={rancho.id} value={rancho.id}>
                    🏡 {rancho.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ACTION DIRECT BUTTONS */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSupabaseSettings(true)}
                className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-3xs cursor-pointer border ${
                  isSupabaseActive
                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-110 border-emerald-200'
                    : isSupabaseConfigured() && supabaseSyncError
                      ? 'bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200'
                }`}
                title="Configurações e Sincronização em Nuvem (Supabase)"
              >
                <Database className={`h-3.5 w-3.5 ${isSupabaseActive ? 'text-emerald-600' : 'text-slate-500'}`} />
                <span className="hidden lg:inline">
                  {isSupabaseActive ? 'Supabase Conectado' : 'Configurar Supabase'}
                </span>
                {isSupabaseActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                )}
              </button>

              <button
                id="rancho-btn-rename"
                onClick={() => {
                  const currentName = ranchos.find(r => r.id === activeRanchoId)?.name || '';
                  const newName = prompt("Digite o novo nome para este Rancho:", currentName);
                  if (newName && newName.trim()) {
                    handleRenameActiveRancho(newName);
                  }
                }}
                className="p-2 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-3xs cursor-pointer"
                title="Renomear Rancho atual"
              >
                <Edit className="h-3.5 w-3.5 text-slate-400" /> <span className="hidden md:inline">Renomear</span>
              </button>

              <button
                id="rancho-btn-delete"
                onClick={() => {
                  const currentName = ranchos.find(r => r.id === activeRanchoId)?.name || '';
                  handleDeleteRancho(activeRanchoId, currentName);
                }}
                className="p-2 bg-white hover:bg-red-50 text-slate-400 hover:text-red-700 border border-slate-200 hover:border-red-100 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-3xs cursor-pointer"
                title="Excluir Rancho atual"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500/70" /> <span className="hidden md:inline">Excluir</span>
              </button>

              <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block"></div>

              <button
                id="rancho-btn-create"
                onClick={() => {
                  const name = prompt("Qual o nome do novo Rancho para gerenciar e consolidar reservas?");
                  if (name && name.trim()) {
                    handleCreateRancho(name);
                  }
                }}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" /> <span className="sm:inline">Criar Rancho</span>
              </button>
            </div>
          </div>
        </section>

        {/* METRICS & VIEW OF TAB: PAINEL */}
        {activeTab === 'painel' && (
          <div className="space-y-6">

            {/* QUICK CONTROLS BAR: FILTERS */}
            <section id="filters-section" className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-sm">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider font-sans">
                    <Filter className="h-4 w-4 text-slate-400" />
                    Filtros Consolidados & Funil de Auditoria
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium">Controle de visualização em tempo real</span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5">
                  
                  {/* SEARCH QUERY */}
                  <div className="relative">
                    <Search className="absolute left-3 top-2 text-slate-400 h-4 w-4" />
                    <input
                      id="filter-search"
                      type="text"
                      placeholder="Buscar hóspede, Notas..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 pr-3 py-1.5 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100/50 focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
                    />
                  </div>

                  {/* SELECT MONTH */}
                  <div>
                    <select
                      id="filter-month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="py-1.5 px-3 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100/50 focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
                    >
                      <option value="all">📅 Todos os Meses (2026)</option>
                      {MONTH_NAMES.map((name, idx) => (
                        <option key={idx} value={idx + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* SELECT CHANNELS */}
                  <div>
                    <select
                      id="filter-origin"
                      value={selectedOrigin}
                      onChange={(e) => setSelectedOrigin(e.target.value)}
                      className="py-1.5 px-3 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100/50 focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
                    >
                      <option value="all">📣 Todas as Origens (Marketing)</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Indicação (Boca a Boca)">Indicação (Boca a Boca)</option>
                      <option value="Airbnb">Airbnb</option>
                      <option value="Booking.com">Booking.com</option>
                      <option value="Google Search">Google Search</option>
                      <option value="Outros">Outras Origens</option>
                    </select>
                  </div>

                  {/* SELECT BOOKING STATUS */}
                  <div>
                    <select
                      id="filter-status"
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                      className="py-1.5 px-3 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100/50 focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
                    >
                      <option value="all">📝 Status: Todos</option>
                      <option value="Confirmada">Confirmadas (Ativas)</option>
                      <option value="Cancelada">Canceladas</option>
                    </select>
                  </div>

                  {/* SELECT PAYMENT CATEGORY */}
                  <div>
                    <select
                      id="filter-payment"
                      value={paymentFilter}
                      onChange={(e) => setPaymentFilter(e.target.value)}
                      className="py-1.5 px-3 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100/50 focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-slate-800 outline-hidden transition-all duration-200"
                    >
                      <option value="all">💳 Financeiro: Todos</option>
                      <option value="pago">Total Pago (Reservado)</option>
                      <option value="sinal_pago">Sinal Recebido (Parcial)</option>
                      <option value="pendente_total">Pendente Total (A Receber)</option>
                    </select>
                  </div>

                </div>

                {/* ACTIVE FILTER DISMISS */}
                {(searchQuery || selectedMonth !== 'all' || selectedOrigin !== 'all' || selectedStatus !== 'all' || paymentFilter !== 'all') && (
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-2 rounded-xl border border-slate-100">
                    <span className="text-xs text-slate-500">
                      Filtros ativos: exibições limitadas. Encontrado <strong className="text-slate-900">{filteredReservations.length} de {reservations.length}</strong> itens.
                    </span>
                    <button 
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedMonth('all');
                        setSelectedOrigin('all');
                        setSelectedStatus('all');
                        setPaymentFilter('all');
                      }}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold cursor-pointer transition-colors"
                    >
                      Limpar Filtros ✕
                    </button>
                  </div>
                )}

              </div>
            </section>

            {/* FINANCE BLOCK / OPERATIONAL KPIS */}
            <section id="kpi-block" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
              
              {/* CARD 1: TOTAL FATURAMENTO */}
              <div 
                id="kpi-card-faturamento" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-emerald-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Faturamento</span>
                  <div className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[9px] font-extrabold tracking-wider">BRUTO</div>
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-slate-400 text-xs font-semibold">R$</span>
                  <span className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900">
                    {metrics.grossBilling.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1">
                  <div className="p-0.5 bg-emerald-50 text-emerald-700 rounded-full flex items-center justify-center border border-emerald-100">
                    <TrendingUp className="h-2.5 w-2.5" />
                  </div>
                  <span className="text-[10px] text-slate-500 font-normal">Contratos fechados ativamente</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-slate-900 group-hover:bg-emerald-500 transition-colors"></div>
              </div>

              {/* CARD 2: SALDO RECEBIDO (SINAL) */}
              <div 
                id="kpi-card-sinal" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-emerald-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sinal Pago</span>
                  <Wallet className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-emerald-500 text-xs font-bold">R$</span>
                  <span className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-emerald-700">
                    {metrics.receivedValue.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-500 font-normal">
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">💰 {metrics.grossBilling > 0 ? Math.round((metrics.receivedValue / metrics.grossBilling) * 100) : 0}%</span>
                  <span>em carteira</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-emerald-500"></div>
              </div>

              {/* CARD 3: VALOR A RECEBER */}
              <div 
                id="kpi-card-a-receber" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-amber-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">A Receber</span>
                  <Clock className="h-4 w-4 text-amber-500" />
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-amber-500 text-xs font-bold font-sans">R$</span>
                  <span className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-amber-600">
                    {metrics.toReceiveValue.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1 text-[10px] text-slate-500 font-normal">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Coleta no check-in</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-amber-500"></div>
              </div>

              {/* CARD 4: COUNT GUESTS */}
              <div 
                id="kpi-card-hospedes" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-blue-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Hóspedes</span>
                  <Users2 className="h-4 w-4 text-blue-500" />
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tracking-tight">
                    {metrics.guestsCount}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">Pessoas</span>
                </div>
                <div className="mt-2.5 flex items-center gap-1 text-[10px] text-slate-500 font-normal">
                  <span className="font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">Equipe</span>
                  <span>Impacto de limpeza</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-blue-500"></div>
              </div>

              {/* CARD 5: RESERVAS CONFIRMADAS */}
              <div 
                id="kpi-card-reservas" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-indigo-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Reservas</span>
                  <CalendarDays className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tracking-tight">
                    {metrics.totalReservations}
                  </span>
                  <span className="text-xs text-slate-400 font-medium font-sans">Estadias</span>
                </div>
                <div className="mt-2.5 flex items-center gap-1 text-[10px] text-slate-500 font-normal">
                  <span className="font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">⚡ Média</span>
                  <span>{metrics.averageGuests.toFixed(1)} pess/grupo</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-indigo-500"></div>
              </div>

              {/* CARD 6: TICKET MEDIO (BONUS STAT) */}
              <div 
                id="kpi-card-ticket" 
                className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs relative overflow-hidden group hover:border-purple-500/30 hover:shadow transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ticket Médio</span>
                  <div className="px-1.5 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[9px] font-extrabold tracking-wider">DESEMPENHO</div>
                </div>
                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className="text-purple-600 text-xs font-bold">R$</span>
                  <span className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900">
                    {metrics.averageTicket.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1 text-[10px] text-slate-500 font-normal">
                  <span className="font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-100">Grupo</span>
                  <span>Valor médio estadia</span>
                </div>
                <div className="absolute top-0 inset-x-0 h-[3px] bg-purple-500"></div>
              </div>

            </section>

            {/* VISUALIZATION CHARTS ROW (BENTO GRID STYLE WITH NO HIGH IMPORTS) */}
            <section id="charts-bento-grid" className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              
              {/* LEFT: DONUT & FUNNEL CHART MARGIN FOR CHANNELS (lg:col-span-2) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between lg:col-span-2">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Canais de Atração (Marketing)</h3>
                      <p className="text-[11px] text-slate-500 font-light">Origens de marketing por receita de hospedagem</p>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Conversão</span>
                  </div>

                  {/* MINI METRIC CHANNEL GRAPH CONTAINER */}
                  <div className="grid grid-cols-2 gap-4 items-center justify-center my-3 pb-2 border-b border-slate-50">
                    
                    {/* SVG CIRCULAR TRACK */}
                    <div className="relative flex justify-center py-2 h-full items-center">
                      <svg className="w-24 h-24 transform -rotate-90">
                        <circle
                          cx="48"
                          cy="48"
                          r="39"
                          stroke="#f1f5f9"
                          strokeWidth="8"
                          fill="transparent"
                        />
                        {/* Highlights dominant item (Instagram or recommendations usually) */}
                        <circle
                          cx="48"
                          cy="48"
                          r="39"
                          stroke="#10b981"
                          strokeWidth="8"
                          fill="transparent"
                          strokeDasharray={245}
                          strokeDashoffset={245 - (245 * (marketingChannelsData[0]?.percent || 0)) / 100}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-bold text-slate-900 font-mono">{marketingChannelsData[0]?.percent}%</span>
                        <span className="text-[9px] text-slate-400 tracking-wider uppercase font-bold">Principal</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Canal Líder:</span>
                      <p className={`text-sm font-extrabold tracking-tight ${getChannelText(marketingChannelsData[0]?.name || '')}`}>
                        {marketingChannelsData[0]?.name}
                      </p>
                      <p className="text-[11px] text-slate-500 font-light leading-snug">
                        Gerou <strong className="text-slate-800">{marketingChannelsData[0]?.count} contratos</strong> totalizando <strong className="text-emerald-700 font-mono font-bold">{formatCurrency(marketingChannelsData[0]?.amount)}</strong>.
                      </p>
                    </div>

                  </div>

                  {/* ALL CHANNELS LINEAR METRIC LIST */}
                  <div className="space-y-3.5 mt-4">
                    {marketingChannelsData.map((channel, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-sm ${getChannelColor(channel.name)}`}></span>
                            <span className="truncate max-w-[150px]">{channel.name}</span>
                          </div>
                          <div>
                            <span className="font-extrabold text-slate-900 font-mono">{channel.count}</span>
                            <span className="text-slate-400 font-light ml-1 text-[10px]">({channel.percent}%)</span>
                          </div>
                        </div>
                        {/* PROGRESS BAR */}
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${getChannelColor(channel.name)} rounded-full`}
                            style={{ width: `${channel.percent}%` }}
                          ></div>
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                          <span>Estadias: {channel.count} grupos</span>
                          <span className="font-mono text-slate-600 font-semibold">{formatCurrency(channel.amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-light">
                  <div className="flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                    <span>Concreta insights: Priorize investimentos nos canais de maior conversão.</span>
                  </div>
                </div>

              </div>

              {/* RIGHT: MONTHLY PROGRESSION & FINANCIAL FLOW FORECAST (lg:col-span-3) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs lg:col-span-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Previsibilidade Cronológica (2026)</h3>
                      <p className="text-[11px] text-slate-500 font-light">Volume de faturamento por check-in futuro para controle de caixa</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded bg-emerald-600"></span>
                        <span className="text-[10px] font-bold text-slate-500">Recebido</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded bg-amber-400"></span>
                        <span className="text-[10px] font-bold text-slate-500">A Receber</span>
                      </div>
                    </div>
                  </div>

                  {/* CUSTOM SVG PROGRESSIVE BAR GRAPH */}
                  <div className="relative pt-2 h-64 flex flex-col justify-between select-none">
                    
                    {/* VALUE GUIDES */}
                    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[9px] text-slate-400 font-mono pr-2">
                      <div className="w-full border-b border-dashed border-slate-100 pb-0.5 text-right">{formatCurrency(maxBillingInYear)}</div>
                      <div className="w-full border-b border-dashed border-slate-100 pb-0.5 text-right">{formatCurrency(maxBillingInYear * 0.75)}</div>
                      <div className="w-full border-b border-dashed border-slate-100 pb-0.5 text-right">{formatCurrency(maxBillingInYear * 0.5)}</div>
                      <div className="w-full border-b border-dashed border-slate-100 pb-0.5 text-right">{formatCurrency(maxBillingInYear * 0.25)}</div>
                      <div className="w-full flex justify-end text-slate-350">R$ 0,00</div>
                    </div>

                    {/* BARS GRID */}
                    <div className="h-44 flex items-end justify-between relative pl-1 pr-6 z-10">
                      {monthlyProgress.map((m, idx) => {
                        const totalHeightPercent = maxBillingInYear > 0 ? (m.grossBilling / maxBillingInYear) * 100 : 0;
                        const receivedPercent = m.grossBilling > 0 ? (m.receivedValue / m.grossBilling) * 100 : 0;
                        const toReceivePercent = 100 - receivedPercent;

                        const isCurrentHovered = hoveredMonthIdx === idx;

                        return (
                          <div 
                            key={idx} 
                            className="flex flex-col items-center flex-1 h-full mx-1 group cursor-pointer relative"
                            onMouseEnter={() => setHoveredMonthIdx(idx)}
                            onMouseLeave={() => setHoveredMonthIdx(null)}
                          >
                            {/* HOVER TOOLTIP IN THE GRAPH */}
                            {isCurrentHovered && m.grossBilling > 0 && (
                              <div className="absolute -top-24 left-1/2 transform -translate-x-1/2 z-30 bg-slate-900 text-white p-3 rounded-xl text-[10px] shadow-xl w-40 pointer-events-none border border-slate-800 transition-all duration-150">
                                <div className="font-extrabold text-emerald-400 border-b border-slate-800 pb-1.5 mb-1.5 uppercase tracking-wider">{m.month} (2026)</div>
                                <div className="flex justify-between mb-0.5">
                                  <span className="text-slate-400">Total Bruto:</span>
                                  <span className="font-mono font-extrabold">{formatCurrency(m.grossBilling)}</span>
                                </div>
                                <div className="flex justify-between mb-0.5">
                                  <span className="text-slate-400 text-[9px]">Sinal Pago:</span>
                                  <span className="font-mono text-emerald-300 font-bold">{formatCurrency(m.receivedValue)}</span>
                                </div>
                                <div className="flex justify-between mb-1">
                                  <span className="text-slate-400 text-[9px]">A Receber:</span>
                                  <span className="font-mono text-amber-300 font-bold">{formatCurrency(m.toReceiveValue)}</span>
                                </div>
                                <div className="flex justify-between text-blue-300 border-t border-slate-800 pt-1.5 mt-1">
                                  <span className="font-medium text-slate-400">Hóspedes:</span>
                                  <span className="font-bold font-mono">{m.guestsCount} pas</span>
                                </div>
                              </div>
                            )}

                            {/* HOVER GLOW BAR */}
                            <div className="absolute inset-x-0 bottom-0 bg-slate-500 opacity-0 group-hover:opacity-10 rounded-t-lg h-full transition-opacity mt-4 pointer-events-none"></div>

                            {/* DOCK BAR SEGMENT COLUMN */}
                            <div 
                              className="w-full relative rounded-t-md overflow-hidden flex flex-col justify-end transition-all duration-200 hover:scale-110 shadow-xs"
                              style={{ height: `${Math.max(totalHeightPercent, 3)}%` }}
                            >
                              {m.grossBilling > 0 ? (
                                <>
                                  {/* A RECEBER FRACTION */}
                                  <div 
                                    className="w-full bg-amber-400 group-hover:bg-amber-355 transition-colors"
                                    style={{ height: `${toReceivePercent}%` }}
                                    title={`A Receber: ${formatCurrency(m.toReceiveValue)}`}
                                  />
                                  {/* RECEBIDO/SINAL FRACTION */}
                                  <div 
                                    className="w-full bg-emerald-600/95 group-hover:bg-emerald-600 transition-colors border-t border-emerald-500/10"
                                    style={{ height: `${receivedPercent}%` }}
                                    title={`Sinal Recebido: ${formatCurrency(m.receivedValue)}`}
                                  />
                                </>
                              ) : (
                                <div className="w-full h-1 bg-slate-200" title="Sem faturamento no mês" />
                              )}
                            </div>

                          </div>
                        );
                      })}
                    </div>

                    {/* AXIS MONTHS */}
                    <div className="flex justify-between pl-1 pr-6 border-t border-slate-100 pt-2 text-[9px] text-slate-500 font-bold uppercase tracking-wider font-sans">
                      {monthlyProgress.map((m, idx) => (
                        <div key={idx} className="flex-1 text-center truncate mx-0.5">
                          {m.month.slice(0, 3)}
                        </div>
                      ))}
                    </div>

                  </div>
                </div>

                <div className="pt-4 mt-6 border-t border-slate-100 text-xs text-slate-500 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between font-light">
                  <span className="flex items-center gap-1">
                    <Info className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                    Controle inteligente: Passe o cursor sobre o gráfico para auditar os valores do mês.
                  </span>
                  
                  <div className="flex gap-2">
                    <button 
                      onClick={handleExportCSV}
                      className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Exportar CSV
                    </button>
                    <button 
                      onClick={handleResetData}
                      className="px-3 py-1 bg-white hover:bg-red-50 text-slate-600 hover:text-red-700 rounded-lg border border-slate-200 hover:border-red-200 transition-colors text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resetar Dados
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* TABULAR VIEW AND BOOKINGS MANAGEMENT */}
            <section id="bookings-management" className="bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden">
              
              {/* TABLE HEADER ACTIONS */}
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                
                <div>
                  <h3 className="text-sm font-extrabold text-slate-950">Histórico de Reservas & Ocupação</h3>
                  <p className="text-xs text-slate-400 font-light mt-0.5">Visão consolidada correspondente ao funil ativo: <strong className="text-slate-800 font-bold">{filteredReservations.length} estadias</strong></p>
                </div>

                <div className="flex items-center gap-2">
                  <button 
                    onClick={openAddModal}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm hover:shadow shadow-emerald-600/10 transition-all duration-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Cadastrar Reserva
                  </button>
                </div>

              </div>

              {/* TABLE GRID AREA */}
              <div className="overflow-x-auto">
                {filteredReservations.length > 0 ? (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                        <th className="py-3 px-5">Check-In</th>
                        <th className="py-3 px-4">Hóspede principal</th>
                        <th className="py-3 px-4">Canal de Atração</th>
                        <th className="py-3 px-4 text-center">Nº Hóspedes</th>
                        <th className="py-3 px-4 text-right">Valor Total</th>
                        <th className="py-3 px-4 text-right">Sinal Pago</th>
                        <th className="py-3 px-4 text-right">Saldo Devedor</th>
                        <th className="py-3 px-4 text-center">Status Reserva</th>
                        <th className="py-3 px-4 text-center">Financeiro</th>
                        <th className="py-3 px-5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 text-xs">
                      {filteredReservations.map((r, idx) => {
                        const remaining = Math.max(0, r.totalValue - r.signalValue);
                        
                        // Payment Badge computation with high-end badges
                        let payBadgeBg = 'bg-stone-50 text-stone-500 border border-stone-200';
                        let payBadgeText = 'Não Identificado';
                        if (r.status === 'Cancelada') {
                          payBadgeBg = 'bg-slate-50 text-slate-400 border border-slate-200/80 line-through';
                          payBadgeText = 'Cancelado';
                        } else if (r.signalValue >= r.totalValue) {
                          payBadgeBg = 'bg-emerald-50 text-emerald-700 border border-emerald-100';
                          payBadgeText = 'Total Pago';
                        } else if (r.signalValue > 0) {
                          payBadgeBg = 'bg-amber-50 text-amber-700 border border-amber-100';
                          payBadgeText = 'Sinal Parcial';
                        } else {
                          payBadgeBg = 'bg-red-50 text-red-700 border border-red-100';
                          payBadgeText = 'Sem Sinal';
                        }

                        // Code details row styling
                        const isCanceled = r.status === 'Cancelada';

                        return (
                          <tr key={r.id} className={`hover:bg-slate-50/50 transition-colors duration-150 ${isCanceled ? 'opacity-65 bg-slate-50/30' : ''}`}>
                            {/* CHECK-IN DATE */}
                            <td className="py-3.5 px-5 whitespace-nowrap font-semibold text-slate-900 font-mono">
                              <span className="flex items-center gap-1.5">
                                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                                {formatDate(r.checkIn)}
                              </span>
                            </td>
                            {/* HOST GUEST IN */}
                            <td className="py-3.5 px-4">
                              <div>
                                <span className={`font-semibold text-slate-800 text-sm ${isCanceled ? 'line-through text-slate-400 font-normal' : ''}`}>{r.guestName}</span>
                                {r.notes && (
                                  <p className="text-[10px] font-normal text-slate-400 truncate max-w-[200px]" title={r.notes}>
                                    {r.notes}
                                  </p>
                                )}
                              </div>
                            </td>
                            {/* ORIGIN CANAL */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getChannelPill(r.origin)}`}>
                                {r.origin}
                              </span>
                            </td>
                            {/* HEADS INDEX */}
                            <td className="py-3.5 px-4 text-center font-bold font-mono text-slate-700">
                              {r.guestsCount}
                            </td>
                            {/* TOTAL VALUE */}
                            <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900">
                              <span className={isCanceled ? 'line-through text-slate-350' : ''}>{formatCurrency(r.totalValue)}</span>
                            </td>
                            {/* DEPOSIT VALUE */}
                            <td className="py-3.5 px-4 text-right font-mono text-emerald-700 font-medium">
                              <span className={isCanceled ? 'line-through text-slate-300' : ''}>{formatCurrency(r.signalValue)}</span>
                            </td>
                            {/* DUES REMAINING */}
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                              <span className={`${isCanceled ? 'line-through text-slate-300 font-normal' : ''} ${remaining > 0 && !isCanceled ? 'text-amber-600' : ''}`}>
                                {formatCurrency(remaining)}
                              </span>
                            </td>
                            {/* STATUS RES */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                r.status === 'Confirmada' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'
                              }`}>
                                {r.status}
                              </span>
                            </td>
                            {/* STATUS PAYMENT */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${payBadgeBg}`}>
                                {payBadgeText}
                              </span>
                            </td>
                            {/* BUTTON ACTIONS */}
                            <td className="py-3.5 px-5 whitespace-nowrap text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  title="Editar reserva"
                                  onClick={() => openEditModal(r)}
                                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Edit className="h-4 w-4" />
                                </button>
                                <button
                                  title="Excluir reserva"
                                  onClick={() => handleDeleteReservation(r.id, r.guestName)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className="py-16 p-5 text-center flex flex-col items-center justify-center">
                    <AlertCircle className="h-12 w-12 text-slate-200 mb-3" />
                    <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Nenhum dado localizado</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm font-light">Tente redefinir seus filtros ou cadastrar uma nova reserva usando o formulário para visualizar estadias.</p>
                  </div>
                )}
              </div>

            </section>

          </div>
        )}

        {/* VIEW: COPIAR FORMULAS DO GOOGLE SHEETS */}
        {activeTab === 'formulas' && (
          <section id="google-sheets-integration" className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-sm space-y-6">
            
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
                Guia e Automações de Fórmulas para o Google Sheets
              </h2>
              <p className="text-xs text-slate-500 mt-1 font-light">
                Conecte as respostas do seu Google Forms ao Looker Studio ou alimente este painel diretamente estruturando fórmulas inteligentes na sua planilha.
              </p>
            </div>

            {/* STRUCTURING RECOMMENDATION COLS */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wide">
                <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-extrabold text-[10px]">Fase 1</span>
                Arquitetura de Colunas Homologada na Planilha
              </h3>
              <p className="text-xs text-slate-500 font-light">
                Para carregar dados via cópia-cola ou processar fórmulas perfeitamente, organize sua planilha com este sequenciamento de colunas:
              </p>
              
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mt-2">
                {GOOGLE_SHEETS_RECOMMENDED_COLS.map((col, idx) => (
                  <div key={idx} className="bg-slate-50 p-4 rounded-xl border border-slate-200/70 text-center flex flex-col justify-between hover:bg-slate-100/50 transition-colors duration-150">
                    <span className="text-[11px] font-bold font-mono text-emerald-700 bg-emerald-50 w-7 h-7 rounded-lg flex items-center justify-center mx-auto mb-1.5 border border-emerald-100">
                      {col.letter}
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 leading-tight">{col.name}</h4>
                      <p className="text-[10px] text-slate-400 mt-0.5 font-light">{col.type}</p>
                    </div>
                    <div className="mt-2 text-[9px] font-mono text-slate-600 bg-white p-1 rounded border border-slate-100 truncate">
                      {col.example}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* FORMULAS TO COPY */}
            <div className="space-y-4 pt-5 border-t border-slate-100">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wide">
                <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-extrabold text-[10px]">Fase 2</span>
                Fórmulas Prontas do Google Sheets (Copiar & Colar)
              </h3>
              <p className="text-xs text-slate-500 font-light">
                Insira estas fórmulas na linha 2 das suas respectivas colunas para que o Google Sheets execute o cálculo de auditoria de caixa de forma automática!
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SHEETS_FORMULAS.map((item) => (
                  <div key={item.id} className="bg-slate-50 p-5 rounded-2xl border border-slate-200/70 flex flex-col justify-between hover:border-slate-350 transition-colors duration-200">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-150 uppercase tracking-wider">{item.title}</h4>
                        <span className="text-[10px] text-slate-400 font-mono tracking-wider">SHEETS BR</span>
                      </div>
                      <p className="text-xs font-bold text-slate-800 tracking-tight">{item.purpose}</p>
                      <p className="text-[11px] text-slate-500 font-light leading-relaxed">{item.explanation}</p>
                      
                      {/* FORMULA DISPLAY */}
                      <div className="font-mono text-[11px] bg-slate-900 text-slate-100 p-3 rounded-xl flex items-center justify-between overflow-x-auto select-all shadow-inner border border-slate-950">
                        <code className="text-emerald-400">{item.formula}</code>
                        <button
                          onClick={() => copyToClipboard(item.formula, item.id)}
                          className="ml-2.5 p-1.5 bg-slate-800 hover:bg-slate-750 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                          title="Copiar fórmula"
                        >
                          {copiedFormulaId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/60 text-[11px] text-slate-500 font-light leading-snug">
                      <strong className="text-slate-800 font-semibold">Como Usar:</strong> {item.stepByStep}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* SHEETS TO LOOKER TIPS */}
            <div className="pt-4 border-t border-slate-100 bg-emerald-50/40 p-4 rounded-xl space-y-2 text-xs text-emerald-800 border border-emerald-100/60">
              <h4 className="font-bold flex items-center gap-1.5 text-emerald-950">
                <Info className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                Dica de Sincronização Automática:
              </h4>
              <ol className="list-decimal list-inside space-y-1 text-emerald-900/90 font-light leading-relaxed">
                <li>No seu painel do Google Sheets, certifique-se de que o formulário está enviando respostas para aba designada.</li>
                <li>As fórmulas adicionadas no passo anterior serão arrastadas automaticamente para novas linhas enviadas pelos hóspedes.</li>
                <li>Para atualizar este painel web de forma rápida, utilize a aba <strong>Importar Planilha</strong> para ler diretamente via API do Sheets ou Colagem rápida.</li>
              </ol>
            </div>

          </section>
        )}        {activeTab === 'importar' && (
          <section id="spreadsheet-paste-importer" className="space-y-6">
            
            {/* 1. SECTOR: SINC AUTOMÁTICA */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                    <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
                    Sincronização Direta & Automática (Google Sheets API)
                  </h2>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-150 px-2 py-0.5 rounded-full uppercase tracking-wider">Recomendado</span>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-light">
                  Conecte o painel diretamente à planilha de controle do <strong className="text-slate-800 font-bold">{ranchos.find(r => r.id === activeRanchoId)?.name || 'Rancho selecionado'}</strong> usando a API do Google Sheets. O painel importará todas as reservas de forma automática, mantendo o controle isolado por rancho.
                </p>
              </div>

              {/* AUTHENTICATION STATUS CARDS */}
              {!googleUser ? (
                <div className="bg-slate-50 border border-slate-200/60 p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-slate-750 uppercase tracking-wider flex items-center gap-1.5">
                      🔒 Autenticação Google Requerida
                    </h4>
                    <p className="text-[11px] text-slate-500 font-light leading-relaxed max-w-xl">
                      Faça login seguro com sua conta do Google para permitir que o painel consulte com segurança os dados de leitura da planilha informada.
                    </p>
                  </div>
                  <div>
                    <button
                      onClick={handleGoogleLogin}
                      type="button"
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
                    >
                      <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 1.56-1.56 2.95-3.18 3.5v2.88h5.13c3.01-2.78 4.74-6.88 4.74-11.75 0-.75-.07-1.48-.2-2.1l-.83-.76z gold" fill="#4285F4"/>
                        <path d="M12.18 21.43c2.75 0 5.06-.91 6.75-2.47l-5.13-2.88c-.9 1.41-2.22 2.25-3.8 2.25-3.08 0-5.69-2.08-6.62-4.88H1.32v3.13c1.78 3.53 5.4 5.98 9.5 5.98z" fill="#34A853"/>
                        <path d="M5.56 13.45c-.24-.73-.38-1.5-.38-2.3s.14-1.57.38-2.3V5.72H1.32c-.88 1.76-1.38 3.73-1.38 5.8s.5 4.04 1.38 5.8l4.24-3.13z" fill="#FBBC05"/>
                        <path d="M12.18 5.67c1.77 0 3.19.61 4.25 1.62l3.18-3.18C17.65 2.1 15.11 1.25 12.18 1.25c-4.1 0-7.72 2.45-9.5 5.98l4.24 3.13c.93-2.8 3.54-4.88 6.62-4.88z" fill="#EA4335"/>
                      </svg>
                      Entrar com Google
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50/40 border border-emerald-100 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-emerald-900">
                  <div className="flex items-center gap-3">
                    {googleUser.photoURL ? (
                      <img src={googleUser.photoURL} alt={googleUser.displayName || 'Google user'} referrerPolicy="no-referrer" className="h-8 w-8 rounded-full border border-emerald-200" />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-emerald-100 flex items-center justify-center font-bold text-xs text-emerald-800">
                        {googleUser.displayName?.slice(0, 1) || 'G'}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold leading-tight">Logado como: {googleUser.displayName}</p>
                      <p className="text-[10px] text-emerald-700/80 leading-normal font-light">{googleUser.email} (Acesso do Google válido)</p>
                    </div>
                  </div>
                  <div>
                    <button
                      onClick={handleGoogleLogout}
                      type="button"
                      className="px-3 py-1 text-[11px] bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50 rounded-lg font-semibold transition"
                    >
                      Desconectar Conta
                    </button>
                  </div>
                </div>
              )}

              {/* SYNC ACTIONS / INPUT SCREEN */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-8 space-y-1.5">
                    <label htmlFor="google-sheet-url-input" className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                      Link da Planilha do Google Sheets para Sincronizar
                    </label>
                    <input
                      id="google-sheet-url-input"
                      type="text"
                      className="w-full px-3.5 py-2 text-xs border border-slate-250 rounded-xl bg-slate-50 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 focus:outline-hidden transition-all duration-200"
                      placeholder="Cole a URL inteira da planilha (ex: https://docs.google.com/spreadsheets/d/1ralywYVEA.../edit#gid=1072058806)"
                      value={tempSheetUrl}
                      onChange={(e) => {
                        setTempSheetUrl(e.target.value);
                        handleUpdateSheetUrl(e.target.value);
                      }}
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <button
                      type="button"
                      onClick={handleSyncGoogleSheet}
                      disabled={isSyncingSheet || !googleToken}
                      className={`w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                        (isSyncingSheet || !googleToken) ? 'opacity-65 cursor-not-allowed bg-emerald-500/80 shadow-none' : ''
                      }`}
                    >
                      {isSyncingSheet ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          Sincronizando do Planilhas...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4" />
                          Sincronizar Planilha Agora
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {!googleToken && (
                  <p className="text-[10px] text-red-500/80 leading-normal font-medium mt-1">
                    ⚠️ Importante: Você precisa "Entrar com Google" acima antes do painel poder sincronizar as linhas da planilha de forma direta.
                  </p>
                )}

                {/* NOTIFICATIONS */}
                {sheetSyncError && (
                  <div className="p-3.5 bg-red-50 text-red-800 border border-red-100 rounded-xl flex items-start gap-2 text-[11px] font-light animate-fadeIn">
                    <AlertCircle className="h-4.5 w-4.5 text-red-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block text-red-900 mb-0.5">Falha na Sincronização:</span>
                      {sheetSyncError}
                    </div>
                  </div>
                )}

                {sheetSyncSuccess && (
                  <div className="p-3.5 bg-emerald-50 text-emerald-800 border border-emerald-110 rounded-xl flex items-start gap-2 text-[11px] font-light animate-fadeIn">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block text-emerald-900 mb-0.5">Mensagem do Sistema:</span>
                      {sheetSyncSuccess}
                    </div>
                  </div>
                )}

                {/* VISUAL COLUMN MAPPER FOR EXTREME LAYOUT RESILIENCE */}
                {showMappingPanel && columnMapping && (
                  <div className="bg-slate-50 border border-slate-200 p-5 rounded-xl space-y-4 animate-fadeIn border-l-4 border-l-emerald-500 shadow-xs">
                    <div className="border-b border-slate-200 pb-2.5 flex items-center justify-between flex-wrap gap-2">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        🗺️ Mapeamento Inteligente de Colunas
                      </h3>
                      <span className="text-[10px] text-slate-600 bg-slate-200/60 px-2 py-0.5 rounded-md font-semibold font-mono">
                        {detectedHeaders.length} colunas encontradas
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed font-light">
                      Nós tentamos reconhecer as colunas automaticamente. Caso alguma esteja incorreta, escolha a coluna correspondente para cada campo abaixo:
                    </p>

                    {detectedRanchoName && (
                      <div className="bg-emerald-50 bg-opacity-80 border border-emerald-100 p-3 rounded-lg flex items-center justify-between text-xs text-emerald-950 gap-3 animate-fadeIn">
                        <div className="flex items-center gap-2">
                          <span className="text-base">🏡</span>
                          <div>
                            <span className="font-bold block">Nome do Rancho Detectado na Planilha:</span>
                            <span className="text-[11px] text-emerald-900 font-bold font-mono">"{detectedRanchoName}"</span>
                          </div>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer bg-white px-2.5 py-1.5 rounded-md border border-emerald-200/80 hover:bg-emerald-50 text-[11px] select-none font-bold shadow-xs">
                          <input 
                            type="checkbox" 
                            checked={shouldAutoRenameRancho} 
                            onChange={(e) => setShouldAutoRenameRancho(e.target.checked)}
                            className="rounded text-emerald-600 focus:ring-emerald-500/20"
                          />
                          Atualizar Nome do Card
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Check In */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          📅 Data de Check-In (Check-In)
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.checkInCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, checkInCol: parseInt(e.target.value, 10) })}
                        >
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Guest Name */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          👤 Nome do Hóspede
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.guestNameCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, guestNameCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Gerar sequencial ("Hóspede #101") --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Total Value */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          💰 Valor Total Fechado
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.totalValueCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, totalValueCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Sem Valor (Inserir R$ 0) --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Signal Value */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          💵 Valor Pago de Sinal / Adiantamento
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.signalValueCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, signalValueCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Sem Sinal (Inserir R$ 0) --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Guests Count */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          👥 Quantidade de Hóspedes
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.guestsCountCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, guestsCountCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Padrão (2 Hóspedes) --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Origin */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          📢 Canal de Atração (Origem)
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.originCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, originCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Padrão ("Outros") --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Status */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          📌 Status da Reserva / Cancelamento (Opcional)
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.statusCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, statusCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Sempre "Confirmada" --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Notes */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 block">
                          📝 Observações / A Receber / Outro Campo (Opcional)
                        </label>
                        <select
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                          value={columnMapping.notesCol}
                          onChange={(e) => setColumnMapping({ ...columnMapping, notesCol: parseInt(e.target.value, 10) })}
                        >
                          <option value="-1">-- Sem observações extras --</option>
                          {detectedHeaders.map((header, idx) => (
                            <option key={idx} value={idx}>
                              Coluna {String.fromCharCode(65 + idx)}: {header}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* LIVE PARSING ROW PREVIEW */}
                    {fetchedRawRows.length > 0 && (
                      <div className="bg-white border border-slate-200 p-3.5 rounded-xl space-y-2 mt-2">
                        <h4 className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest block flex items-center gap-1">
                          <span>🔍</span> Prévia dos dados lidos na Linha 2 com as regras atuais:
                        </h4>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] pt-1.5 border-t border-slate-50 font-light">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Check-in</span>
                            <span className="font-bold text-slate-850">
                              {fetchedRawRows[0][columnMapping.checkInCol] ? (
                                <span className="bg-emerald-50 text-emerald-800 px-1 rounded border border-emerald-100 font-mono">
                                  {fetchedRawRows[0][columnMapping.checkInCol]}
                                </span>
                              ) : (
                                <span className="text-red-500 bg-red-50 px-1 rounded">⚠️ Ausente / Vazio</span>
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Hóspede</span>
                            <span className="font-bold text-slate-800">
                              {columnMapping.guestNameCol !== -1 ? (fetchedRawRows[0][columnMapping.guestNameCol] || '(Vazio)') : 'Hóspede #100'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Valor Total</span>
                            <span className="font-bold text-emerald-700 font-mono">
                              {columnMapping.totalValueCol !== -1 ? (fetchedRawRows[0][columnMapping.totalValueCol] || 'R$ 0') : 'R$ 0'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Sinal Pago</span>
                            <span className="font-bold text-indigo-700 font-mono">
                              {columnMapping.signalValueCol !== -1 ? (fetchedRawRows[0][columnMapping.signalValueCol] || 'R$ 0') : 'R$ 0'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ACTION PANEL BLOCK */}
                    <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between flex-wrap gap-2 text-[11px]">
                      <span className="text-amber-700/80 font-medium">
                        * O mapeamento será salvo automaticamente para o {activeRancho?.name}.
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowMappingPanel(false);
                            setFetchedRawRows([]);
                          }}
                          className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmMappingAndImport(columnMapping)}
                          className="px-5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-xs cursor-pointer transition-all"
                        >
                          Confirmar & Importar {fetchedRawRows.length} Linhas
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RECOMMENDATION STEPS */}
              <div className="bg-emerald-50/20 border border-emerald-100/50 p-4 rounded-xl space-y-2 text-[11px] text-emerald-900 leading-relaxed font-light">
                <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                  💡 Como configurar a sincronização automática perfeita:
                </span>
                <ul className="list-disc list-inside space-y-1 text-emerald-900/80">
                  <li>No seu Google Sheets, certifique-se de que a primeira linha contém os nomes das colunas.</li>
                  <li>Copie e cole a URL da planilha no navegador - ela contém o ID da aba específico (ex: <code className="bg-emerald-50 px-1 border border-emerald-150 rounded">#gid=1072058806</code>).</li>
                  <li>O painel lerá os dados a partir da linha 2 automaticamente, sem que você precise fazer uploads ou cópias constantes!</li>
                </ul>
              </div>
            </div>

            {/* VISUAL SEPARATOR */}
            <div className="relative flex py-3 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
                OU UTILIZE O MÉTODO MANUAL ABAIXO
              </span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            {/* 2. SECTOR: CÓPIA E COLA MANUAL */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-sm space-y-6">
              
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Upload className="h-6 w-6 text-indigo-600" />
                  Importar Reservas via Cópia e Cola Manual
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-light">
                  Copie as linhas da planilha de controle diretamente do Google Sheets e cole abaixo para alimentar especificamente o <strong className="text-indigo-600 font-bold">{ranchos.find(r => r.id === activeRanchoId)?.name || 'Rancho selecionado'}</strong>. Os dados de cada rancho ficam armazenados e isolados de forma independente.
                </p>
              </div>

              {/* STATUS DIALOG */}
              {importStatus.type !== 'idle' && (
                <div className={`p-4 rounded-xl flex items-start gap-3 ${
                  importStatus.type === 'success' 
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-150' 
                    : 'bg-red-50 text-red-800 border border-red-150'
                }`}>
                  {importStatus.type === 'success' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider">{importStatus.type === 'success' ? 'Importação Concluída!' : 'Erro na Importação'}</h4>
                    <p className="text-[11px] font-light mt-0.5">{importStatus.message}</p>
                  </div>
                </div>
              )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* FORM PASTE */}
              <form onSubmit={handleImportPaste} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="spreadsheet-paste-input" className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                    Espaço para Colagem de Células do Sheets
                  </label>
                  <textarea
                    id="spreadsheet-paste-input"
                    className="w-full h-64 p-3 font-mono text-[11px] border border-slate-250 rounded-xl bg-slate-50/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-600 focus:outline-hidden transition-all duration-250 resize-none shadow-inner"
                    placeholder="Cole aqui as linhas copiadas. Exemplo de formatação:&#10;15/05/2026	2400	1200	6	Instagram	João da Silva&#10;20/05/2026	1800	900	4	Airbnb	Pedro Ferreira"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                  />
                  <p className="text-[10px] text-slate-400 font-light">
                    *Dica: Certifique-se de que a planilha possui as colunas essenciais na sequência para um emparelhamento correto.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-4.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-sm shadow-indigo-600/15 hover:shadow transition-all cursor-pointer"
                  >
                    Confirmar e Conciliar Dados
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteText('')}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </form>

              {/* TIPS COL */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/60 space-y-3.5 text-xs text-slate-600 leading-relaxed">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-indigo-600 flex-shrink-0" />
                  Como extrair e colar do seu Google Sheets:
                </h4>
                
                <ol className="list-decimal list-inside space-y-2 text-slate-500 font-light">
                  <li>Acesse sua planilha integrada de respostas do Rancho no Google Sheets.</li>
                  <li>Arraste e selecione com o mouse as linhas correspondentes às estadias que deseja ver no painel.</li>
                  <li>Copie usando <code>Ctrl+C</code> ou <code>Cmd+C</code>.</li>
                  <li>Clique no campo à esquerda, aperte `Ctrl+V` ou `Cmd+V` para colar, e envie para consolidar de imediato.</li>
                </ol>

                <div className="p-4.5 bg-white rounded-xl border border-slate-200/50 text-[11px] space-y-2 text-slate-500">
                  <span className="font-semibold block text-slate-800">Ordem Sugerida Recomendada:</span>
                  <div className="font-mono text-[10px] text-indigo-700 bg-indigo-50/50 p-2 rounded-lg border border-indigo-100">
                    Check-In | Total Estadia | Sinal Pago | Qtd Hóspedes | Canal | Nome Hóspede
                  </div>
                  <p className="text-[10px] italic text-slate-400">
                    O parser inteligente converterá datas nacionais, faturamentos, formatos de moeda e ignorará colunas extras ausentes.
                  </p>
                </div>
              </div>

            </div>

          </div>

          </section>
        )}

      </main>

      {/* FOOTER - THE BEAUTIFULLY POLISHED SLATE FOOTER */}
      <footer id="app-footer" className="mt-16 bg-slate-950 border-t border-slate-900 py-10 text-slate-400">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-5 text-center md:text-left">
          <div>
            <h4 className="text-sm font-extrabold text-white tracking-wide">
              {ranchos.find(r => r.id === activeRanchoId)?.name || 'Rancho das Palmeiras'}
            </h4>
            <p className="text-xs text-slate-500 font-light mt-0.5">Painel Executivo de Gestão de Reservas, Auditoria e Faturamento Comercial.</p>
          </div>
          <div className="flex flex-col items-center md:items-end gap-1">
            <p className="text-xs text-slate-400">© 2026 Rancho das Palmeiras Inc. Todos os direitos reservados.</p>
            <p className="font-mono text-[9px] text-slate-600 tracking-widest uppercase">UTCTIME: 2026-05-26 00:30Z | Painel de Inteligência</p>
          </div>
        </div>
      </footer>

      {/* --- ADD / EDIT RESERVATION MODAL DIALOG --- */}
      {isAddModalOpen && (
        <div id="reservation-modal-backdrop" className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          
          <div 
            id="reservation-modal-container"
            className="bg-white rounded-2xl border border-slate-200/80 max-w-lg w-full overflow-hidden shadow-2xl relative animate-in fade-in zoom-in-95 duration-150"
          >
            
            {/* MODAL HEADER */}
            <div className="px-5 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  {editingReservation ? `Editar Reserva: ${editingReservation.guestName}` : 'Cadastrar Nova Reserva no Rancho'}
                </h3>
                <p className="text-[11px] text-slate-400 font-light mt-0.5">Informe as especificações da estadia para calibrar os painéis de faturamento.</p>
              </div>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* MODAL FORM BODY */}
            <form onSubmit={handleSaveReservation} className="p-5 space-y-4">
              
              {/* ERROR BLOCK */}
              {formError && (
                <div className="p-3 bg-red-50 border border-red-150 text-red-800 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-655 flex-shrink-0" />
                  <span className="font-medium">{formError}</span>
                </div>
              )}

              {/* GUEST NAME */}
              <div className="space-y-1">
                <label htmlFor="form-guest-name" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Nome do Hóspede Principal *</label>
                <input
                  id="form-guest-name"
                  type="text"
                  required
                  placeholder="Ex: João da Silva"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-medium"
                />
              </div>

              {/* CHECK-IN AND CHECK-OUT */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="form-check-in" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Data de Check-In *</label>
                  <input
                    id="form-check-in"
                    type="date"
                    required
                    value={formCheckIn}
                    onChange={(e) => setFormCheckIn(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-mono font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="form-check-out" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Data de Check-Out *</label>
                  <input
                    id="form-check-out"
                    type="date"
                    required
                    value={formCheckOut}
                    onChange={(e) => setFormCheckOut(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-mono font-semibold"
                  />
                </div>
              </div>

              {/* PRICES INFO */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="form-total-value" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Valor da Estadia (Total) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">R$</span>
                    <input
                      id="form-total-value"
                      type="number"
                      required
                      min="0"
                      placeholder="0,00"
                      value={formTotalValue}
                      onChange={(e) => setFormTotalValue(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full text-xs pl-8 pr-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-mono font-bold"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="form-signal-value" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Valor de Sinal/Entrada</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">R$</span>
                    <input
                      id="form-signal-value"
                      type="number"
                      min="0"
                      placeholder="0,00"
                      value={formSignalValue}
                      onChange={(e) => setFormSignalValue(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full text-xs pl-8 pr-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* METRIC AUTO DISPLAY: A RECEBER */}
              <div className="bg-slate-50 px-4 py-2.5 rounded-xl flex items-center justify-between border border-slate-100 text-xs text-slate-500">
                <span className="font-light">Saldo restante pendente (Check-in):</span>
                <span className="font-mono text-sm text-slate-900 font-extrabold">{formatCurrency(formAReceber)}</span>
              </div>

              {/* COUNT GUESTS AND ORIGINS */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="form-guests" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Quantidade de Hóspedes *</label>
                  <input
                    id="form-guests"
                    type="number"
                    required
                    min="1"
                    max="50"
                    value={formGuests}
                    onChange={(e) => setFormGuests(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="form-origin-select" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Origem do Cliente</label>
                  <select
                    id="form-origin-select"
                    value={formOrigin}
                    onChange={(e) => setFormOrigin(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-white border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all font-bold"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="Indicação (Boca a Boca)">Indicação (Boca a Boca)</option>
                    <option value="Airbnb">Airbnb</option>
                    <option value="Booking.com">Booking.com</option>
                    <option value="Google Search">Google Search</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>
              </div>

              {/* BOOKING STATUS AND NOTES */}
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status Comercial:</span>
                  <label className="inline-flex items-center text-xs text-slate-700 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formStatus === 'Confirmada'}
                      onChange={() => setFormStatus('Confirmada')}
                      className="text-emerald-600 focus:ring-emerald-500/50 mr-1.5 cursor-pointer h-3.5 w-3.5"
                    />
                    Confirmada
                  </label>
                  <label className="inline-flex items-center text-xs text-red-600 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formStatus === 'Cancelada'}
                      onChange={() => setFormStatus('Cancelada')}
                      className="text-red-500 focus:ring-red-500/50 mr-1.5 cursor-pointer h-3.5 w-3.5"
                    />
                    Cancelada
                  </label>
                </div>

                <div className="space-y-1">
                  <label htmlFor="form-notes" className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">Observações Internas</label>
                  <textarea
                    id="form-notes"
                    placeholder="Refeições inclusas, avisos de chalé, necessidades especiais de mobilidade, etc."
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-250 rounded-lg outline-hidden focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 transition-all h-14 resize-none font-medium text-slate-700"
                  />
                </div>
              </div>

              {/* SUBMIT BUTTON ACTIONS */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm shadow-emerald-500/10 hover:shadow transition-all cursor-pointer"
                >
                  {editingReservation ? 'Salvar Alterações' : 'Cadastrar Reserva'}
                </button>
              </div>

            </form>

          </div>
          
        </div>
      )}

      {/* --- DATABASE / SUPABASE CONTROL & STATUS DIALOG --- */}
      {showSupabaseSettings && (
        <div id="supabase-modal-backdrop" className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div 
            id="supabase-modal-container"
            className="bg-white rounded-2xl border border-slate-200/80 max-w-2xl w-full overflow-hidden shadow-2xl relative animate-in fade-in zoom-in-95 duration-155"
          >
            {/* HEADER */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-955 flex items-center gap-2">
                    Banco de Dados em Nuvem (Supabase)
                  </h3>
                  <p className="text-[11px] text-slate-400 font-light mt-0.5">Sincronize e centralize as planilhas e reservas de todos os seus Ranchos permanentemente.</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSupabaseSettings(false)}
                className="p-1.5 text-slate-400 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* BODY */}
            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              
              {/* CURRENT CONNECTION STATUS */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex items-center justify-between flex-wrap gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Status da Sincronização</span>
                  <div className="flex items-center gap-2.5">
                    <span className={`inline-block h-3 w-3 rounded-full ${isSupabaseConfigured() && isSupabaseActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400 animate-pulse'}`}></span>
                    <span className="text-sm font-extrabold text-slate-800">
                      {isSupabaseConfigured() && isSupabaseActive ? 'Nuvem Conectada & Sincronizada' : 'Modo Offline (LocalStorage)'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSyncingWithSupabase(true);
                      await loadInitialData();
                    }}
                    disabled={isSyncingWithSupabase}
                    className="px-3 py-1.5 bg-white border border-slate-250 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-3xs"
                  >
                    <RefreshCw className={`h-3 w-3 text-slate-500 ${isSyncingWithSupabase ? 'animate-spin' : ''}`} />
                    Testar Conexão / Atualizar
                  </button>
                </div>
              </div>

              {/* SUCCESS / ERROR NOTIFICATIONS */}
              {supabaseSyncError && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl text-xs flex items-start gap-2.5 animate-fadeIn">
                  <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold block text-amber-955">Status da conexão:</span>
                    <p className="font-light text-amber-900 leading-relaxed">{supabaseSyncError}</p>
                    <p className="text-[10px] text-amber-700 font-medium">Assegure-se de que rodou o SQL de criação das tabelas no painel do Supabase antes de conectar.</p>
                  </div>
                </div>
              )}

              {isSupabaseConfigured() && isSupabaseActive && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-905 px-4 py-3 rounded-xl text-xs flex items-start gap-2.5 animate-fadeIn">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold block text-emerald-950">Banco de Dados em Nuvem Ativo!</span>
                    <p className="font-light text-emerald-900 leading-relaxed">As alterações que você fizer nos Ranchos, links de planilhas de controle e reservas do painel serão salvas instantaneamente em nuvem de forma centralizada.</p>
                  </div>
                </div>
              )}

              {/* HOW TO CONFIGURE INSTRS */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-widest">📝 Como Ativar e Conectar seu Supabase</h4>
                <div className="bg-amber-50/40 border border-amber-100 rounded-xl p-4 text-xs space-y-2.5 text-slate-800 font-light">
                  <p>
                    Para parar de persistir localmente no navegador e passar a utilizar o <strong>Supabase</strong> para armazenar tudo na nuvem com segurança, declare as duas seguintes chaves de ambiente no menu de configurações (ou no seu arquivo <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-slate-900">.env</code>):
                  </p>
                  <ul className="list-disc list-inside space-y-1 pl-1 font-mono text-[11px] text-slate-900 font-bold bg-white/70 p-2.5 rounded-lg border border-amber-200/50">
                    <li>VITE_SUPABASE_URL = (Url do seu projeto Supabase)</li>
                    <li>VITE_SUPABASE_ANON_KEY = (Sua chave anônima / anon public key)</li>
                  </ul>
                  <p className="text-[10px] text-slate-500 italic mt-1 font-medium">
                    * Após salvar as chaves no painel, recarregue a página para iniciar o pareamento automático.
                  </p>
                </div>
              </div>

              {/* MIGRATION COMPONENT */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Upload className="h-4 w-4 text-indigo-500 mt-0.5 animate-bounce" />
                  <div>
                    <h5 className="text-xs font-bold text-slate-900">Exportar/Migrar Dados Locais atuais para o Supabase</h5>
                    <p className="text-[11px] text-slate-500 font-light mt-0.5">
                      Você possui Ranchos e reservas salvas localmente neste navegador? Se você acabou de configurar as variáveis de ambiente, transfira tudo para sua nuvem com um clique.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center justify-between flex-wrap gap-2 pt-1.5 border-t border-slate-200">
                  <span className="text-[10px] text-slate-400 font-medium">Isso não apagará seus dados locais, apenas fará o upload para a nuvem.</span>
                  <button
                    type="button"
                    disabled={!isSupabaseConfigured() || isSyncingWithSupabase}
                    onClick={async () => {
                      if (!confirm('Deseja enviar todas as propriedades e cadastros salvos localmente no navegador agora para o banco do seu Supabase?')) return;
                      setIsSyncingWithSupabase(true);
                      setSupabaseSyncError('');
                      try {
                        const { ranchosUploaded, reservationsUploaded } = await dbPushLocalDataToCloud(
                          ranchos,
                          getLocalReservationsForRancho
                        );
                        alert(`Sucesso! Exportação concluída com êxito.\n✔ ${ranchosUploaded} Ranchos carregados.\n✔ ${reservationsUploaded} reservas salvas na nuvem.`);
                        await loadInitialData();
                      } catch (err: any) {
                        alert(`Erro ao tentar exportar dados locais para nuvem: ${err.message}`);
                      } finally {
                        setIsSyncingWithSupabase(false);
                      }
                    }}
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 disabled:cursor-not-allowed"
                  >
                    <Upload className="h-3 w-3" />
                    Enviar Dados Locais para Nuvem
                  </button>
                </div>
              </div>

              {/* SQL SCHEMA BLOCK */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-widest flex items-center gap-1">
                    <span>⚡</span> 1º PASSO: Execute as tabelas no Supabase
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
                      alert('Código SQL de configuração do banco copiado com sucesso!');
                    }}
                    className="px-2.5 py-1 text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-md flex items-center gap-1 transition-colors cursor-pointer border border-slate-200 shadow-3xs"
                  >
                    <Copy className="h-2.5 w-2.5" />
                    Copiar Código SQL
                  </button>
                </div>

                <div className="relative">
                  <pre className="text-[10px] font-mono p-4 bg-slate-900 text-slate-300 rounded-xl overflow-x-auto max-h-[160px] leading-relaxed select-all">
                    {SUPABASE_SQL_SCHEMA}
                  </pre>
                </div>
              </div>

            </div>

            {/* FOOTER */}
            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowSupabaseSettings(false)}
                className="px-5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer shadow-xs transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

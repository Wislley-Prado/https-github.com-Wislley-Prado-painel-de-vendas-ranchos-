export interface SheetFormula {
  id: string;
  title: string;
  purpose: string;
  formula: string;
  explanation: string;
  stepByStep: string;
}

export const SHEETS_FORMULAS: SheetFormula[] = [
  {
    id: 'formula-a-receber',
    title: 'Cálculo de "A Receber"',
    purpose: 'Calcular o saldo restante que o hóspede deve pagar na entrada (check-in) baseado no valor total e no sinal enviado.',
    formula: '=B2 - C2',
    explanation: 'Subtrai o "Valor de Sinal/Entrada" (Coluna C) do "Valor Total da Estadia" (Coluna B).',
    stepByStep: 'Insira na coluna "F" (por exemplo, "A Receber") na linha 2: =B2-C2. Depois, arraste o canto inferior direito da célula para baixo para aplicar a todas as outras linhas.'
  },
  {
    id: 'formula-status-automatico',
    title: 'Status de Pagamento Automático',
    purpose: 'Classificar se a reserva está totalmente paga, se apenas o sinal foi pago ou se ничего não foi pago.',
    formula: '=SE(C2>=B2; "Totalmente Pago"; SE(C2>0; "Sinal Pago"; "Pendente Total"))',
    explanation: 'Se o sinal for igual ou maior que o total, marca como "Totalmente Pago". Se o sinal for maior que 0 mas menor que o total, marca como "Sinal Pago". Senão, marca como "Pendente Total".',
    stepByStep: 'Crie uma coluna chamada "Status de Pagamento". Insira na célula correspondente à linha 2: =SE(C2>=B2; "Totalmente Pago"; SE(C2>0; "Sinal Pago"; "Pendente Total")). Arraste para as outras células.'
  },
  {
    id: 'formula-soma-mes',
    title: 'Faturamento Mensal (Mês Selecionado)',
    purpose: 'Somar todo o faturamento de um mês específico (ex: Janeiro) buscando nas datas de Check-In.',
    formula: '=SOMASES(B:B; A:A; ">=01/01/2026"; A:A; "<=31/01/2026")',
    explanation: 'Soma os valores da coluna B se a data correspondente na coluna A estiver dentro do intervalo do mês escolhido (ex: Janeiro de 2026).',
    stepByStep: 'Crie uma tabela resumo com os meses do ano. Na célula ao lado de "Janeiro de 2026", insira a fórmula acima. Substitua as datas de início e fim para cada mês correspondente!'
  },
  {
    id: 'formula-soma-canal',
    title: 'Soma por Canal de Atração',
    purpose: 'Contabilizar quantas reservas ou quanto faturamento veio de um canal específico (ex: Instagram) para medir o marketing.',
    formula: '=CONT.SE(E:E; "Instagram")',
    explanation: 'Conta quantas vezes a palavra "Instagram" aparece na coluna "Origem do Cliente" (Coluna E).',
    stepByStep: 'Em uma tabela de canais, liste os canais (Instagram, Airbnb, etc). Na célula de contagem ao lado de "Instagram", use a fórmula acima. Substitua o texto "Instagram" pelo canal correspondente.'
  }
];

export const GOOGLE_SHEETS_RECOMMENDED_COLS = [
  { letter: 'A', name: 'Data de Check-in', type: 'Data (DD/MM/AAAA)', example: '15/05/2026' },
  { letter: 'B', name: 'Valor Total da Estadia', type: 'Moeda (R$)', example: 'R$ 2.400,00' },
  { letter: 'C', name: 'Valor de Sinal/Entrada', type: 'Moeda (R$)', example: 'R$ 1.200,00' },
  { letter: 'D', name: 'Quantidade de Hóspedes', type: 'Número Inteiro', example: '8' },
  { letter: 'E', name: 'Origem do Cliente (Canal)', type: 'Texto / Lista', example: 'Instagram' },
  { letter: 'F', name: 'A Receber (Fórmula)', type: 'Moeda (Fórmula)', example: '=B2-C2' },
  { letter: 'G', name: 'Status (Fórmula)', type: 'Texto (Fórmula)', example: 'Sinal Pago' }
];

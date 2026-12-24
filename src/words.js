// The few words the table checks need, in the languages people send invoices and reports in.

const TOTAL = [
  '(?:grand|sub|net|gross|overall|final|combined|running|section|page|quote|invoice|order|project|group)?[\\s-]*totals?', 'sum', 'sum total', '(?:total )?amount (?:due|payable)', 'balance due', 'total due',
  'gesamt\\p{L}*', 'zwischensumme', 'summe', 'insgesamt', 'endbetrag', 'rechnungsbetrag', '(?:sous|sub)[\\s-]*tota(?:l|ux)', 'totaux', 'montant total', 'somme', 'subtotale', 'totale', 'suma', 'importe total', 'totaal', 'subtotaal', 'totalt', 'delsumma', 'summa', 'i alt', 'yhteensä',
  'razem', 'ogółem', 'celkem', 'spolu', 'összesen', 'jumlah', 'kabuuan', 'tổng(?: cộng)?', 'cộng', 'toplam', 'ara toplam', 'genel toplam', 'итого', 'всего', 'усього', 'разом', 'σύνολο', 'סה"כ', 'סהכ',
  'المجموع', 'الإجمالي', 'الاجمالي', 'إجمالي', 'اجمالي', 'المجموع الفرعي', 'المجموع الكلي', 'مجموع', 'جمع', 'کل', 'कुल', 'योग', 'उप-योग', 'মোট', 'மொத்தம்', 'മൊത്തം', 'ആകെ', 'మొత్తం', '合計', '小計', '総計', '合计', '小计', '总计', '總計', '总额', '합계', '소계', '총계', '총합계', 'รวม', 'รวมทั้งหมด',
].join('|');
const edge = '[^\\p{L}\\p{N}]';
const starts = new RegExp(`^${edge}*(?:${TOTAL})(?=$|${edge})`, 'iu');
const ends = new RegExp(`(?:^|${edge})(?:${TOTAL})${edge}*$`, 'iu');
const NOT_TOTAL = /(?:%|percent(?:age)?|share|part|portion|proportion|rate)\s+(?:of|in)\s+|\bper\b|\bof (?:the )?(?:grand )?totals?\b|\btotal (?:cost )?of ownership\b|\btotal (?:number|no\.?|area|weight|length|time|assets?|solar|quality)\b.{12,}/i;

/** Is this row or column a total of the others? */
export const isTotal = (label) => {
  const t = label.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60 || t.split(' ').length > 8 || NOT_TOTAL.test(t)) return false;
  return starts.test(t) || ends.test(t.replace(/\s*\([^)]*\)\s*$/, ''));
};
export const isGrand = (label) => /\bgrand\b|\boverall\b|\bfinal\b|amount (?:due|payable)|balance due|total due|genel|總計|总计|総計|الكلي/i.test(label);
export const isAverage = (label) => /^\W*(?:averages?|avg\.?|mean|arithmetic mean|durchschnitt|mittelwert|moyenne|promedio|media|média|gemiddelde|średnia|ortalama|среднее|المتوسط|平均|평균)(?=$|[^\p{L}])/iu.test(label.trim());
export const isMinus = (label) => label.split(/\s+/).length <= 8 && /\b(?:less|minus|discounts?|deductions?|rebate|credit|refund|withh[oe]ld\w*|deposit|prepaid|already paid|paid|rabatt|abzüglich|remise|escompte|descuento|desconto|sconto|korting|indirim)\b|خصم|割引|折扣|할인/i.test(label);
export const isTax = (label) => label.split(/\s+/).length <= 10 && /\b(?:vat|gst|hst|pst|sales tax|tax|tva|mwst|ust|umsatzsteuer|iva|btw|moms|kdv|ppn|igv|dph|cgst|sgst|igst|service charge|zakat)\b|ضريبة|消費税|税|부가세/i.test(label);
export const isPart = (label) => /^\W*(?:of which|o\/w|incl(?:uding|\.)?|thereof|davon|dont|di cui|de los cuales|waarvan|memo)\b/i.test(label);
/** Columns where adding the rows up makes no sense. */
export const isRate = (label) => /(?:^|\b|_)(?:rate|price|avg|average|mean|median|margin|ratio|index|score|rank|per|unit cost|cost\/|cpc|cpm|ctr|cpa|roas|roi|yield|age|year|id|no\.?|code|std|sd|min|max|p-?value|preis|prix|precio|prezzo|prijs|einzelpreis)(?:\b|_|$)|\/\s?(?:unit|hour|hr|day|month|kg|m2|m²|sqm)|単価|单价|단가|سعر/i.test(label);
export const isShare = (label) => /%|\b(?:share|percent(?:age)?|split|allocation|mix|distribution|weight(?:ing|age)?|proportion|anteil|part|porcentaje|percentuale|quota)\b|نسبة|割合|占比|비율/i.test(label);
export const isChange = (label) => /change|growth|increase|decrease|\bvs\b|versus|yoy|y\/y|qoq|mom\b|variance|\bvar\b|delta|\bdiff|Δ|\+\/-|uplift|veränderung|évolution|variation|variación|crecimiento|تغير|増減|増加|同比|증감/i.test(label);
export const isQty = (label) => /\b(?:qty|quantity|quantities|units?|hours?|hrs|days?|nights?|pcs|pieces|pax|people|persons?|seats?|licen[cs]es|headcount|count|no\. of|number of|menge|anzahl|stunden|quantité|qté|cantidad|quantità|aantal|adet|ilość)\b|الكمية|数量|수량/i.test(label) && !/price|cost|rate|per\b/i.test(label);
export const isPrice = (label) => /price|unit cost|cost per|\brate\b|\bper\b|each|unit value|day rate|einzelpreis|preis|prix|p\.u\.|precio|prezzo|prijs|fiyat|cena|سعر|単価|单价|단가/i.test(label);
export const isAmount = (label) => /amount|total|line total|subtotal|value|\bcost\b|\bsum\b|betrag|gesamt|montant|importe|importo|bedrag|tutar|kwota|المبلغ|الإجمالي|المجموع|金額|金额|금액/i.test(label) && !/unit/i.test(label);

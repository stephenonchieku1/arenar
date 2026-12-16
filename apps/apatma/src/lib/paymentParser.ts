/**
 * Intelligent parser for mobile payment confirmation messages (M-Pesa, Bank, Airtel Money)
 * Extracts transaction reference code, amount paid, payment method, and timestamps.
 */

export interface ParsedPaymentMessage {
  rawMessage: string;
  reference?: string;
  amount?: number;
  paymentMethod: 'MPESA' | 'BANK' | 'CASH';
  payerName?: string;
  payerPhone?: string;
  recipient?: string;
  dateTime?: string;
}

export function parsePaymentMessage(text: string, defaultAmount?: number): ParsedPaymentMessage {
  if (!text || typeof text !== 'string') {
    return {
      rawMessage: '',
      paymentMethod: 'MPESA',
      amount: defaultAmount,
    };
  }

  const clean = text.trim();
  let reference: string | undefined;
  let amount: number | undefined;
  let paymentMethod: 'MPESA' | 'BANK' | 'CASH' = 'MPESA';
  let dateTime: string | undefined;

  // 1. Reference code detection:
  // Standard Kenyan M-Pesa format: starts with 10 alphanumeric chars before "Confirmed."
  const mpesaConfirmedMatch = clean.match(/^([A-Z0-9]{8,12})\s+Confirmed/i);
  if (mpesaConfirmedMatch) {
    reference = mpesaConfirmedMatch[1].toUpperCase();
    paymentMethod = 'MPESA';
  } else {
    // Check for "Ref: XYZ" or "Transaction ID: XYZ" or standalone 10-char alphanumeric code
    const refMatch = clean.match(/(?:Ref(?:erence)?|Trans(?:action)?(?:\s+ID)?|Txn\s*ID)[:\s]+([A-Z0-9\-]+)/i);
    if (refMatch) {
      reference = refMatch[1].toUpperCase();
    } else {
      const standaloneCode = clean.match(/\b([A-Z0-9]{10})\b/i);
      if (standaloneCode) {
        reference = standaloneCode[1].toUpperCase();
      }
    }
  }

  // 2. Payment method detection:
  if (/bank|equity|kcb|co-?op|stanbic|absa|ncba|pesalink|wire|transfer/i.test(clean)) {
    paymentMethod = 'BANK';
  } else if (/cash/i.test(clean) && !/mpesa|m-pesa/i.test(clean)) {
    paymentMethod = 'CASH';
  } else {
    paymentMethod = 'MPESA';
  }

  // 3. Amount detection:
  // e.g. "Ksh10,000.00 sent to" or "paid Ksh 10,000" or "Ksh 10,000.00"
  // Prioritize the amount sent/paid over the subsequent "balance is Ksh..."
  const priorityAmountMatch =
    clean.match(/(?:Ksh|KES|KSH)\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)(?:\s+(?:sent|paid|transferred|to))/i) ||
    clean.match(/(?:sent|paid|transferred)\s+(?:Ksh|KES|KSH)\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i) ||
    clean.match(/(?:Ksh|KES|KSH)\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);

  if (priorityAmountMatch) {
    const parsedAmt = parseFloat(priorityAmountMatch[1].replace(/,/g, ''));
    if (!isNaN(parsedAmt) && parsedAmt > 0) {
      amount = parsedAmt;
    }
  }

  // Fallback to default amount if not found in SMS
  if (!amount && defaultAmount && defaultAmount > 0) {
    amount = defaultAmount;
  }

  // 4. Date & Time detection:
  const dateMatch = clean.match(/on\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
  if (dateMatch) {
    dateTime = `${dateMatch[1]} at ${dateMatch[2]}`;
  }

  return {
    rawMessage: clean,
    reference,
    amount,
    paymentMethod,
    dateTime,
  };
}

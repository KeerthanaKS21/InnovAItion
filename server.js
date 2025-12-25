const express = require('express');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const natural = require('natural');

// Initialize NLP utilities
const stemmer = natural.PorterStemmer;
const tokenizer = new natural.WordTokenizer();

const app = express();
const PORT = process.env.PORT || 3000;

// Budget tracking storage
const budgetsFile = path.join(__dirname, 'budgets.json');
let budgets = {};
let transactions = [];

// Load budgets from file if exists
function loadBudgets() {
  try {
    if (fs.existsSync(budgetsFile)) {
      const data = fs.readFileSync(budgetsFile, 'utf8');
      budgets = JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading budgets:', error.message);
    budgets = {};
  }
}

// Save budgets to file
function saveBudgets() {
  try {
    fs.writeFileSync(budgetsFile, JSON.stringify(budgets, null, 2));
  } catch (error) {
    console.error('Error saving budgets:', error.message);
  }
}

// Load budgets on startup
loadBudgets();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({ storage });

// Function to extract transactions from PDF text
function extractTransactions(text) {
  const transactions = [];
  
  // First, try Google Pay UPI format
  const googlePayTransactions = extractGooglePayTransactions(text);
  if (googlePayTransactions.length > 0) {
    return googlePayTransactions;
  }

  // Fallback to general format extraction
  return extractGeneralBankFormat(text);
}

// Extract Google Pay UPI transactions
function extractGooglePayTransactions(text) {
  const transactions = [];
  
  // Pattern for Google Pay: Date, Time, Details, Amount
  // Date format: "01Nov,2025" or "01Nov2025" etc
  // Amount format: "₹500" or "₹1,000"
  
  const lines = text.split('\n');
  
  // Look for lines with rupee amounts
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // Look for rupee amount at the end
    const amountMatch = line.match(/₹([\d,]+(?:\.\d{2})?)\s*$/);
    if (!amountMatch) continue;
    
    // Now look backwards for date
    let dateValue = null;
    let dateLineIdx = i;
    
    // Check current line and previous lines for date
    for (let j = i; j >= Math.max(0, i - 5); j--) {
      const checkLine = lines[j].trim();
      // Match date like "01Nov,2025" or "01Nov 2025"
      const dateMatch = checkLine.match(/(\d{1,2}[A-Za-z]{3},?\d{4})/);
      if (dateMatch) {
        dateValue = dateMatch[1];
        dateLineIdx = j;
        break;
      }
    }
    
    if (!dateValue) continue;
    
    // Extract details from lines between date and amount
    let details = '';
    for (let j = dateLineIdx; j <= i; j++) {
      let lineText = lines[j].trim();
      // Remove date, time, and amount
      lineText = lineText.replace(/\d{1,2}[A-Za-z]{3},?\d{4}/, '');
      lineText = lineText.replace(/\d{1,2}:\d{2}(?:AM|PM)/i, '');
      lineText = lineText.replace(/₹[\d,]+(?:\.\d{2})?/, '');
      lineText = lineText.replace(/UPITransactionID:[^\s]*/gi, '');
      lineText = lineText.replace(/Paid(?:by|to)StateBankofIndia\d+/gi, '');
      lineText = lineText.trim();
      if (lineText) {
        details += ' ' + lineText;
      }
    }
    
    details = details.replace(/\s+/g, ' ').trim();
    
    if (!details) continue;
    
    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    
    if (!isNaN(amount)) {
      // Determine if it's debit or credit based on "Paid to" or "Received from"
      const isCredit = details.toLowerCase().includes('received');
      
      transactions.push({
        date: dateValue,
        details: details,
        amount: isCredit ? amount : -amount
      });
    }
  }
  
  return transactions;
}

// Extract general bank format transactions
function extractGeneralBankFormat(text) {
  const transactions = [];
  const lines = text.split('\n');
  
  // Multiple date format patterns
  const datePatterns = [
    /^(\d{1,2}\/\d{1,2}\/\d{2,4})/,           // MM/DD/YYYY or DD/MM/YYYY
    /^(\d{4}-\d{2}-\d{2})/,                    // YYYY-MM-DD
    /^(\d{1,2}-\w+-\d{2,4})/,                  // DD-Mon-YYYY
    /^(\d{1,2}\s+\w+\s+\d{2,4})/,              // DD Month YYYY
    /^(\w+\s+\d{1,2},?\s+\d{4})/,              // Month DD, YYYY
  ];

  // Amount patterns (handles negative, currency symbols, etc)
  const amountPatterns = [
    /(-?\$?\s*[\d,]+\.\d{2})\s*$/,             // -$1,234.56 or $1,234.56
    /(-?[\d,]+\.\d{2})\s*$/,                   // -1,234.56 or 1,234.56
    /(-?\s*[\d,]+\.?\d{0,2})(?:\s+(?:CR|DR|Debit|Credit))?$/i,  // Number with CR/DR
  ];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    
    if (line.length < 5) continue;

    let dateMatch = null;
    let dateValue = null;

    // Try to find date at start of line
    for (const pattern of datePatterns) {
      dateMatch = line.match(pattern);
      if (dateMatch) {
        dateValue = dateMatch[1];
        break;
      }
    }

    if (!dateMatch) continue;

    // Try to find amount at end of line
    let amountMatch = null;
    let amountValue = null;

    for (const pattern of amountPatterns) {
      amountMatch = line.match(pattern);
      if (amountMatch) {
        amountValue = amountMatch[1];
        break;
      }
    }

    if (!amountMatch) continue;

    // Extract description (between date and amount)
    let details = line
      .replace(dateValue, '')
      .replace(amountValue, '')
      .trim();

    // Clean up description
    details = details
      .replace(/^\s*[-•]\s*/g, '')  // Remove leading bullet points
      .replace(/\s+/g, ' ')          // Normalize spaces
      .trim();

    if (details.length === 0) {
      details = 'Transaction';
    }

    // Parse amount (remove currency symbol, spaces, commas)
    let amount = amountValue
      .replace(/[$\s]/g, '')
      .replace(/,/g, '');
    
    amount = parseFloat(amount);

    if (!isNaN(amount) && details !== 'Transaction') {
      transactions.push({
        date: dateValue,
        details: details,
        amount: amount
      });
    }
  }

  return transactions;
}

// ============= BUDGET TRACKING FUNCTIONS =============

// Aggregate transactions by category and month
function aggregateTransactionsByMonth(transactionsList, month = null) {
  const aggregation = {};
  
  transactionsList.forEach(tx => {
    const category = tx.category || 'Other';
    
    if (!aggregation[category]) {
      aggregation[category] = {
        total: 0,
        count: 0,
        transactions: []
      };
    }
    
    aggregation[category].total += Math.abs(tx.amount);
    aggregation[category].count += 1;
    aggregation[category].transactions.push({
      date: tx.date,
      amount: tx.amount,
      details: tx.details,
      confidence: tx.confidence
    });
  });
  
  return aggregation;
}

// Compare spending with budget
function compareBudgets(spending, budgetConfig) {
  const analysis = {
    timestamp: new Date().toISOString(),
    categories: [],
    totalSpent: 0,
    totalBudget: 0,
    overallStatus: 'OK',
    alerts: []
  };
  
  // Analyze each category
  for (const [category, spendData] of Object.entries(spending)) {
    const budgetLimit = budgetConfig[category] || Infinity;
    const spent = Math.abs(spendData.total);
    const remaining = budgetLimit - spent;
    const percentUsed = (spent / budgetLimit) * 100;
    
    let status = 'OK';
    if (spent > budgetLimit) {
      status = 'EXCEEDED';
    } else if (percentUsed >= 80) {
      status = 'WARNING';
    }
    
    analysis.categories.push({
      category,
      budget: budgetLimit === Infinity ? 'Unlimited' : budgetLimit,
      spent,
      remaining: budgetLimit === Infinity ? 'N/A' : remaining,
      percentUsed: budgetLimit === Infinity ? 'N/A' : percentUsed.toFixed(1) + '%',
      status,
      transactionCount: spendData.count
    });
    
    analysis.totalSpent += spent;
    if (budgetLimit !== Infinity) {
      analysis.totalBudget += budgetLimit;
    }
    
    // Generate alerts
    if (status === 'EXCEEDED') {
      analysis.alerts.push({
        type: 'EXCEEDED',
        category,
        message: `Budget exceeded by ₹${(spent - budgetLimit).toFixed(2)} in ${category}`,
        severity: 'HIGH'
      });
      analysis.overallStatus = 'EXCEEDED';
    } else if (status === 'WARNING') {
      analysis.alerts.push({
        type: 'WARNING',
        category,
        message: `${percentUsed.toFixed(1)}% of ${category} budget used (₹${spent.toFixed(2)} of ₹${budgetLimit})`,
        severity: 'MEDIUM'
      });
      if (analysis.overallStatus === 'OK') {
        analysis.overallStatus = 'WARNING';
      }
    }
  }
  
  // Check for uncategorized spending
  const categoriesInBudget = Object.keys(budgetConfig);
  const categoriesInSpending = Object.keys(spending);
  
  categoriesInSpending.forEach(cat => {
    if (!categoriesInBudget.includes(cat)) {
      analysis.alerts.push({
        type: 'INFO',
        category: cat,
        message: `No budget set for ${cat} - spent ₹${spending[cat].total.toFixed(2)}`,
        severity: 'LOW'
      });
    }
  });
  
  return analysis;
}

// ============= END BUDGET TRACKING FUNCTIONS =============

// Enhanced category definitions with weighted keywords and synonyms
const categoryKeywords = {
  'Groceries & Food': {
    keywords: ['grocery', 'supermarket', 'whole', 'trader joe', 'kitchen','safeway', 'kroger', 'walmart', 'costco', 'market', 'produce', 'farmers market', 'organic', 'bakery'],
    synonyms: ['food store', 'produce', 'market', 'grocer'],
    weight: 1.0
  },
  'Dining & Food Delivery': {
    keywords: ['restaurant', 'cafe', 'coffee', 'pizza', 'burger', 'food delivery', 'doordash', 'uber eats', 'grubhub', 'dining', 'juice', 'diner', 'bistro', 'pizzeria', 'taco', 'sushi', 'takeout'],
    synonyms: ['eat out', 'delivered food', 'takeaway', 'delivery'],
    weight: 1.0
  },
  'Transportation': {
    keywords: ['uber', 'lyft', 'taxi', 'gas', 'fuel', 'parking', 'transit', 'bus', 'train', 'airline', 'flight', 'metro', 'vehicle', 'transportation', 'carpool', 'toll'],
    synonyms: ['ride', 'commute', 'travel', 'mobility'],
    weight: 1.0
  },
  'Entertainment': {
    keywords: ['movie', 'theater', 'netflix', 'spotify', 'gaming', 'game', 'concert', 'entertainment', 'cinema', 'hulu', 'disney', 'steam', 'playstation'],
    synonyms: ['streaming', 'games', 'shows', 'entertainment'],
    weight: 0.95
  },
  'Utilities': {
    keywords: ['electric', 'electricity', 'water', 'gas bill', 'internet', 'phone', 'utility', 'broadband', 'wifi', 'power', 'utility bill'],
    synonyms: ['bill', 'service', 'connection'],
    weight: 1.0
  },
  'Healthcare': {
    keywords: ['pharmacy', 'doctor', 'hospital', 'medical', 'dentist', 'cvs', 'walgreens', 'health', 'medicine', 'clinic', 'physician', 'vaccine', 'prescription'],
    synonyms: ['health', 'medical', 'drug store', 'medicine'],
    weight: 1.0
  },
  'Shopping': {
    keywords: ['amazon', 'retail', 'mall', 'store', 'shop', 'shopping', 'clothing', 'apparel', 'technology', 'electronics', 'target', 'bestbuy', 'ebay', 'clothing store'],
    synonyms: ['purchase', 'goods', 'merchandise'],
    weight: 0.9
  },
  'Subscription': {
    keywords: ['subscription', 'membership', 'premium', 'netflix', 'spotify', 'prime', 'annual', 'monthly fee', 'subscription service'],
    synonyms: ['service', 'membership fee', 'recurring'],
    weight: 1.0
  },
  'Insurance': {
    keywords: ['insurance', 'premium', 'coverage', 'policy', 'claim', 'health insurance', 'car insurance', 'home insurance'],
    synonyms: ['policy', 'protection', 'coverage'],
    weight: 1.0
  },
  'Education': {
    keywords: ['school', 'university', 'college', 'tuition', 'course', 'training', 'education', 'books', 'udemy', 'coursera', 'learning'],
    synonyms: ['learning', 'school', 'academic'],
    weight: 0.95
  },
  'Transfer': {
    keywords: ['received from', 'transfer', 'sent to', 'refund'],
    synonyms: ['money transfer', 'payment transfer'],
    weight: 0.85
  },
  'UPI & Payments': {
    keywords: ['upi', 'paid to', 'received from', 'gpay', 'paytm', 'phonepay'],
    synonyms: ['payment', 'transfer', 'digital payment'],
    weight: 0.9
  }
};

// Enhanced categorization function with ML-like approach
function categorizeTransaction(details, amount = 0) {
  const detailsLower = details.toLowerCase();
  const tokens = tokenizer.tokenize(detailsLower);
  const stemmedTokens = tokens.map(token => stemmer.stem(token));
  
  const scores = {};
  
  // Score each category
  for (const [category, categoryData] of Object.entries(categoryKeywords)) {
    let score = 0;
    
    // Check exact keyword matches
    for (const keyword of categoryData.keywords) {
      const keywordTokens = tokenizer.tokenize(keyword.toLowerCase());
      const stemmedKeywords = keywordTokens.map(token => stemmer.stem(token));
      
      // Check if any stemmed keyword matches any stemmed token
      for (const stemmedKeyword of stemmedKeywords) {
        if (stemmedTokens.includes(stemmedKeyword)) {
          score += 2; // Exact match gets higher weight
        }
      }
      
      // Check substring match (for compound keywords)
      if (detailsLower.includes(keyword.toLowerCase())) {
        score += 3;
      }
    }
    
    // Check synonym matches
    for (const synonym of categoryData.synonyms) {
      if (detailsLower.includes(synonym.toLowerCase())) {
        score += 1;
      }
    }
    
    // Apply category weight
    scores[category] = score * categoryData.weight;
  }
  
  // Find best matching category
  const bestMatch = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  
  if (bestMatch && bestMatch[1] > 0) {
    return {
      category: bestMatch[0],
      confidence: Math.min(bestMatch[1] / 5, 1.0) // Normalize confidence to 0-1
    };
  }
  
  // Default to 'Other' with low confidence
  return {
    category: 'Other',
    confidence: 0.3
  };
}

// Function to categorize transaction

// API endpoint to process PDF
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const dataBuffer = fs.readFileSync(filePath);

    // Parse PDF
    const data = await pdfParse(dataBuffer);
    let pdfText = data.text;

    // If PDF text is empty, it might be a scanned PDF
    if (!pdfText || pdfText.trim().length < 10) {
      console.log('PDF appears to be image-based, attempting OCR...');
      try {
        const Tesseract = require('tesseract.js');
        
        // Convert PDF pages to images and perform OCR
        // Note: This is a simplified approach - for production, use pdf-image + sharp
        pdfText = 'OCR_ATTEMPTED_BUT_LIBRARIES_NOT_FULLY_INSTALLED';
        
      } catch (ocrError) {
        console.log('OCR not available:', ocrError.message);
        pdfText = '';
      }
    }

    // Extract transactions
    let transactions = extractTransactions(pdfText);

    // Add categories with confidence scores
    transactions = transactions.map(transaction => {
      const categoryResult = categorizeTransaction(transaction.details, transaction.amount);
      return {
        ...transaction,
        category: categoryResult.category,
        confidence: categoryResult.confidence
      };
    });

    // Clean up uploaded file
    fs.unlinkSync(filePath);

    // Log for debugging
    console.log(`Extracted ${transactions.length} transactions from PDF`);
    console.log('First 2000 chars of text:', pdfText.substring(0, 2000));

    // Return results
    res.json({
      success: true,
      transactionCount: transactions.length,
      transactions: transactions,
      pdfPreview: pdfText.substring(0, 2000),
      textLength: pdfText.length,
      scannedPdf: pdfText.length < 100
    });

  } catch (error) {
    console.error('Error processing PDF:', error);
    res.status(500).json({ 
      error: 'Failed to process PDF',
      details: error.message 
    });
  }
});

// ============= BUDGET ENDPOINTS =============

// Get current budgets
app.get('/api/budgets', (req, res) => {
  res.json({
    budgets,
    lastUpdated: new Date().toISOString()
  });
});

// Set/Update budget for a category
app.post('/api/budgets', (req, res) => {
  const { category, amount } = req.body;
  
  if (!category || !amount || amount <= 0) {
    return res.status(400).json({ 
      error: 'Invalid request. Provide category and positive amount.' 
    });
  }
  
  budgets[category] = parseFloat(amount);
  saveBudgets();
  
  res.json({
    success: true,
    message: `Budget for ${category} set to ₹${amount}`,
    budgets
  });
});

// Update multiple budgets at once
app.put('/api/budgets', (req, res) => {
  const { budgetsUpdate } = req.body;
  
  if (!budgetsUpdate || typeof budgetsUpdate !== 'object') {
    return res.status(400).json({ 
      error: 'Invalid request. Provide budgetsUpdate object.' 
    });
  }
  
  for (const [category, amount] of Object.entries(budgetsUpdate)) {
    if (amount > 0) {
      budgets[category] = parseFloat(amount);
    }
  }
  
  saveBudgets();
  
  res.json({
    success: true,
    message: 'Budgets updated successfully',
    budgets
  });
});

// Delete a budget
app.delete('/api/budgets/:category', (req, res) => {
  const { category } = req.params;
  
  if (budgets[category]) {
    delete budgets[category];
    saveBudgets();
    res.json({
      success: true,
      message: `Budget for ${category} deleted`,
      budgets
    });
  } else {
    res.status(404).json({ error: 'Category not found' });
  }
});

// Analyze spending against budgets
app.post('/api/analyze-budget', (req, res) => {
  const { transactionsList } = req.body;
  
  if (!transactionsList || !Array.isArray(transactionsList)) {
    return res.status(400).json({ 
      error: 'Invalid request. Provide transactionsList array.' 
    });
  }
  
  // Aggregate transactions by category
  const aggregated = aggregateTransactionsByMonth(transactionsList);
  
  // Compare with budgets
  const analysis = compareBudgets(aggregated, budgets);
  
  res.json({
    success: true,
    analysis,
    aggregatedByCategory: aggregated
  });
});

// Get budget analysis after PDF upload (convenience endpoint)
app.post('/api/upload-with-budget', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const dataBuffer = fs.readFileSync(filePath);

    // Parse PDF
    const data = await pdfParse(dataBuffer);
    let pdfText = data.text;

    if (!pdfText || pdfText.trim().length < 10) {
      console.log('PDF appears to be image-based, attempting OCR...');
      pdfText = '';
    }

    // Extract transactions
    let txList = extractTransactions(pdfText);

    // Add categories with confidence scores
    txList = txList.map(transaction => {
      const categoryResult = categorizeTransaction(transaction.details, transaction.amount);
      return {
        ...transaction,
        category: categoryResult.category,
        confidence: categoryResult.confidence
      };
    });

    // Aggregate and analyze
    const aggregated = aggregateTransactionsByMonth(txList);
    const analysis = compareBudgets(aggregated, budgets);

    // Clean up uploaded file
    fs.unlinkSync(filePath);

    res.json({
      success: true,
      transactionCount: txList.length,
      transactions: txList,
      aggregatedByCategory: aggregated,
      budgetAnalysis: analysis
    });

  } catch (error) {
    console.error('Error processing PDF:', error);
    res.status(500).json({ 
      error: 'Failed to process PDF',
      details: error.message 
    });
  }
});

// ============= END BUDGET ENDPOINTS =============

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

# 💰 Budget Tracking Guide

## Overview
The Expense Categorizer now includes **full budget tracking functionality** with alerts for exceeded budgets.

## How It Works

### Step 1: Set Monthly Budgets (Frontend)
When you load the application at `http://localhost:3000`:

1. **Budget Section at Top** - Shows all 13 categories:
   - Groceries & Food
   - Dining & Food Delivery
   - Transportation
   - Entertainment
   - Utilities
   - Healthcare
   - Shopping
   - Subscription
   - Insurance
   - Education
   - Transfer
   - UPI & Payments
   - Other

2. **Enter Budget Amounts** - Enter monthly budget limit (₹) for each category
   - Example: Groceries: ₹5000, Dining: ₹3000, Transportation: ₹2000

3. **Save Budgets** - Click "💾 Save Budgets" button
   - Budgets are saved to backend (`budgets.json`)
   - Status message confirms: "✅ Budgets saved successfully!"

4. **Load Budgets** - Click "🔄 Load Budgets" to retrieve saved budgets anytime

### Step 2: Upload Bank Statement
1. Click on upload area or drag-drop a PDF
2. System extracts transactions and auto-categorizes them
3. Shows transaction summary with category breakdown

### Step 3: Automatic Budget Analysis
When you upload a PDF after setting budgets:

**The frontend automatically:**
- Sends transactions to backend
- Compares spending with budget limits
- Receives back analysis with alerts

**Budget Analysis Section shows:**

#### ⚠️ Budget Alerts (Color-coded)
- 🔴 **RED (HIGH)** - Category **EXCEEDED** budget
  - Message: "Budget exceeded by ₹X in Category"
  
- 🟠 **ORANGE (MEDIUM)** - Category at **80%+** of budget
  - Message: "X% of Category budget used (₹Y of ₹Z)"
  
- 🟡 **BLUE (LOW)** - No budget set for category but spending exists
  - Message: "No budget set for Category - spent ₹X"

- ✅ **GREEN** - All spending within budget
  - Message: "All spending within budget!"

#### Budget vs Spending Comparison
Shows for each category:
- Budget limit (₹)
- Amount spent (₹)
- Remaining balance (₹)
- Percentage used (%)
- Visual progress bar

### Example Scenario

**You set budgets:**
```
Groceries & Food: ₹5000
Dining & Food Delivery: ₹3000
Transportation: ₹2000
Entertainment: ₹1000
```

**Your bank statement shows spending:**
```
Groceries & Food: ₹4500 (90% used) → ⚠️ WARNING
Dining & Food Delivery: ₹3200 (106% used) → ❌ EXCEEDED by ₹200
Transportation: ₹2100 (105% used) → ❌ EXCEEDED by ₹100
Entertainment: ₹800 (80% used) → ⚠️ WARNING
```

**Alerts displayed:**
- 🔴 Dining & Food Delivery: Budget exceeded by ₹200
- 🔴 Transportation: Budget exceeded by ₹100
- 🟠 Groceries & Food: 90% of budget used
- 🟠 Entertainment: 80% of budget used

---

## API Endpoints Reference

### 1. **Set/Update Single Budget**
```
POST /api/budgets
Body: { "category": "Groceries & Food", "amount": 5000 }
```

### 2. **Update Multiple Budgets**
```
PUT /api/budgets
Body: { 
  "budgetsUpdate": {
    "Groceries & Food": 5000,
    "Dining & Food Delivery": 3000,
    "Transportation": 2000
  }
}
```

### 3. **Get Current Budgets**
```
GET /api/budgets
Returns: { "budgets": {...}, "lastUpdated": "..." }
```

### 4. **Delete Budget**
```
DELETE /api/budgets/:category
```

### 5. **Analyze Spending vs Budget**
```
POST /api/analyze-budget
Body: {
  "transactionsList": [
    { "category": "Groceries & Food", "amount": 2000, "details": "Walmart" },
    { "category": "Dining & Food Delivery", "amount": 1500, "details": "Doordash" }
  ]
}
Response:
{
  "success": true,
  "analysis": {
    "timestamp": "...",
    "categories": [
      {
        "category": "Groceries & Food",
        "budget": 5000,
        "spent": 2000,
        "remaining": 3000,
        "percentUsed": "40.0%",
        "status": "OK",
        "transactionCount": 1
      },
      ...
    ],
    "overallStatus": "OK | WARNING | EXCEEDED",
    "totalSpent": 3500,
    "totalBudget": 8000,
    "alerts": [
      {
        "type": "EXCEEDED | WARNING | INFO",
        "category": "Category Name",
        "message": "...",
        "severity": "HIGH | MEDIUM | LOW"
      }
    ]
  },
  "aggregatedByCategory": {...}
}
```

### 6. **Upload PDF with Budget Analysis** (Convenience endpoint)
```
POST /api/upload-with-budget
Returns transactions + budget analysis in one request
```

---

## Budget Data Storage

Budgets are stored in:
```
expense-categorizer/budgets.json
```

Format:
```json
{
  "Groceries & Food": 5000,
  "Dining & Food Delivery": 3000,
  "Transportation": 2000,
  "Entertainment": 1000
}
```

---

## Frontend Features

### Save Budgets
- Validates all inputs are positive numbers
- Sends to backend via PUT `/api/budgets`
- Saves to `budgets.json` file
- Shows success/error message
- Auto-analyzes transactions if already loaded

### Load Budgets
- Retrieves saved budgets from backend
- Populates all input fields
- Ready to compare with new transactions

### Reset Budgets
- Clears all budget inputs
- Asks for confirmation
- Does NOT delete saved budgets (click Load to restore)

### Real-time Analysis
- After PDF upload, if budgets exist → auto-analyze
- Displays color-coded alerts
- Shows detailed category comparison
- Visual progress bars for each category

---

## Testing the Feature

### Manual Test via PowerShell:

```powershell
# 1. Set budgets
$budgets = @{
    "budgetsUpdate" = @{
        "Groceries & Food" = 5000
        "Dining & Food Delivery" = 3000
        "Transportation" = 2000
    }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/budgets" -Method PUT -Headers @{"Content-Type"="application/json"} -Body $budgets

# 2. Analyze transactions
$txns = @{
    "transactionsList" = @(
        @{"category"="Groceries & Food"; "amount"=2000; "details"="Walmart"},
        @{"category"="Dining & Food Delivery"; "amount"=3200; "details"="Doordash"},
        @{"category"="Transportation"; "amount"=2100; "details"="Uber"}
    )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:3000/api/analyze-budget" -Method POST -Headers @{"Content-Type"="application/json"} -Body $txns | ConvertTo-Json -Depth 5
```

---

## File Locations

- **Server Logic**: [server.js](server.js) - Lines 235-385 (Budget functions)
- **Frontend**: [public/index.html](public/index.html) - Budget section + analysis display
- **Saved Budgets**: `budgets.json` (auto-created on first save)

---

## Status Levels Explained

| Status | Condition | Color | Message |
|--------|-----------|-------|---------|
| OK | Spending < 80% of budget | 🟢 Green | No alert |
| WARNING | 80% ≤ Spending < 100% | 🟠 Orange | Category at X% of budget |
| EXCEEDED | Spending ≥ 100% of budget | 🔴 Red | Budget exceeded by ₹X |
| INFO | No budget set | 🔵 Blue | No budget set for category |

---

## Key Points

✅ **Works:**
- Set budgets for all categories
- Save to persistent storage
- Load previously saved budgets
- Automatic analysis after PDF upload
- Color-coded alerts by severity
- Detailed category breakdowns
- Progress bars for visual representation

✅ **Fully Frontend-Integrated:**
- User enters budgets on frontend
- Budgets sent to backend via API
- Analysis results returned and displayed on frontend
- All alerts shown with color coding and severity

✅ **Real-time:**
- Budgets update immediately on save
- Analysis runs automatically after upload
- Status messages appear instantly

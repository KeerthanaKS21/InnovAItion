# Expense Categorizer

A web application that extracts transactions from bank statement PDFs and categorizes them automatically.

## Features

- 📄 **PDF Upload**: Drag & drop or click to upload bank statement PDFs
- 🔍 **Transaction Extraction**: Automatically extracts date, details, and amount
- 🏷️ **Auto-Categorization**: Intelligently categorizes transactions (Groceries, Dining, Transportation, etc.)
- 📊 **Visual Summary**: View spending by category
- 📥 **Export Options**: Download results as JSON or CSV

## Installation

1. Navigate to the project directory:
```bash
cd expense-categorizer
```

2. Install dependencies:
```bash
npm install
```

## Running the Application

Start the server:
```bash
npm start
```

The application will be available at `http://localhost:3000`

For development with auto-reload:
```bash
npm run dev
```

## How It Works

1. Upload a PDF bank statement
2. The server extracts text from the PDF
3. Transactions are parsed using pattern matching (date, description, amount)
4. Each transaction is automatically categorized based on keywords
5. Results are displayed with statistics and detailed breakdowns
6. Export the data as JSON or CSV

## Supported Categories

- Groceries
- Dining
- Transportation
- Entertainment
- Utilities
- Healthcare
- Shopping
- Subscription
- Other (default)

## File Structure

```
expense-categorizer/
├── server.js           # Express server and PDF processing logic
├── public/
│   └── index.html     # Web interface
├── uploads/           # Temporary PDF storage (auto-created)
├── package.json       # Dependencies
└── README.md          # This file
```

## Customization

To add more categories or adjust keywords, edit the `categorizeTransaction` function in `server.js`.

## Limitations

- Works best with standard PDF bank statements
- May require adjustment based on your bank's statement format
- Maximum file size: 10MB

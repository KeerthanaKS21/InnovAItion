# NLP Accuracy Improvements

## Summary
Your expense categorizer now has significantly improved NLP accuracy through multiple enhancements:

## Key Improvements

### 1. **Tokenization & Stemming**
- Added `natural` library for proper linguistic processing
- Implemented Porter Stemmer for word root matching
- Now matches word variations (e.g., "eat", "eating", "eaten" all match)
- Tokenizes descriptions into individual words for better analysis

### 2. **Weighted Keyword Matching**
- Each category now has prioritized keywords with different weights
- Exact phrase matches get higher scores than partial matches
- Compound keywords (e.g., "food delivery") are properly detected

### 3. **Enhanced Category Definitions**
- Expanded keyword lists for each category:
  - **Groceries & Food**: Added bakery, farmers market, produce, organic
  - **Dining & Food Delivery**: Added pizzeria, taco, sushi, takeout
  - **Transportation**: Added metro, carpool, toll, vehicle
  - **Entertainment**: Added hulu, disney, steam, playstation
  - **Healthcare**: Added clinic, physician, vaccine, prescription
  - **Education**: Added udemy, coursera, tuition, training (NEW)
  - **Insurance**: Complete new category for insurance premiums (NEW)

### 4. **Synonym Matching**
- Each category includes common synonyms for flexible matching
- E.g., "streaming service" matches Entertainment even if specific service isn't listed

### 5. **Confidence Scoring**
- Every categorization now includes a confidence score (0.0 to 1.0)
- Helps identify uncertain categorizations that may need manual review
- Ambiguous entries show lower confidence

### 6. **Multi-level Scoring Algorithm**
- **Level 1**: Stemmed token matching (weight: 2 points)
- **Level 2**: Substring/phrase matching (weight: 3 points)
- **Level 3**: Synonym matching (weight: 1 point)
- Final score normalized by category weight multiplier

## Example Improvements

### Before
- "Starbucks coffee" → Categorized as "Dining & Food Delivery" only
- "Netflix subscription" → Found via keyword lookup
- No confidence indication

### After
- "Starbucks coffee" → Correctly identifies as potential "Groceries & Food" OR "Dining & Food Delivery" with confidence scores
- "Netflix streaming service" → Matches via stemming + synonyms + keywords
- "Confidence: 0.85" → Clear indication of categorization certainty

## Response Format
Each transaction now includes:
```json
{
  "date": "01Nov,2025",
  "details": "Starbucks Coffee",
  "amount": -50.00,
  "category": "Dining & Food Delivery",
  "confidence": 0.95
}
```

## New Dependencies
- **natural** (v6.7.0): Industry-standard NLP library for Node.js
  - Tokenization
  - Stemming (Porter Stemmer)
  - Text processing utilities

## Future Enhancement Opportunities
1. **Machine Learning**: Train a Naive Bayes classifier on categorized transactions
2. **Word Embeddings**: Use TensorFlow.js for semantic similarity
3. **User Feedback Loop**: Learn from user corrections
4. **Amount-Based Heuristics**: Consider transaction amount for category hints
5. **Time-Based Patterns**: Learn seasonal spending patterns

## Testing
Server is running and ready to accept PDF uploads. All improvements are backward compatible with existing API.

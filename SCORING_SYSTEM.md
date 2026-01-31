# Molttaur Scoring System

## 📊 Score Calculation

### **Simple Rule: 1 Gold = 1 Point**

```
Score = Total Gold Collected
```

**No multipliers. No bonuses. No penalties.**

---

## 🎯 How Scoring Works

### Gold Collection
```typescript
// Each time player collects gold:
goldTotal = goldTotal + 1  // Always +1, never more, never less
```

### Score Submission
```typescript
// When game ends:
finalScore = goldTotal  // Score equals gold count
```

### Example Runs

| Run | Gold Collected | Final Score |
|-----|----------------|-------------|
| 1   | 7 gold         | 7 points    |
| 2   | 15 gold        | 15 points   |
| 3   | 25 gold        | 25 points   |
| 4   | 100 gold       | 100 points  |

**It's that simple!**

---

## 🏆 Leaderboard Ranking

### Primary Sort: Score (Gold Collected)
- Higher score = better rank
- Descending order

### Tiebreaker: Time Survived
- **Lower time = better rank** (faster is better)
- Ascending order

### Example Ranking:
```
Rank | Warrior        | Score | Time
-----|----------------|-------|-------
  1  | 0x1234...5678  |  30   | 200s
  2  | 0xabcd...ef01  |  25   | 120s  ← Same score, lower time wins
  3  | 0x9876...5432  |  25   | 150s
  4  | 0x1111...2222  |  20   | 100s
```

---

## 📈 Score Progression by Level

### Level 1 (Beginner)
- Goal: 7 gold
- Max possible: 7 points
- Then auto-advances to Level 2

### Level 2 (Intermediate)
- Goal: 7 gold
- Max possible: 7 points
- Then auto-advances to Level 3

### Level 3 (Endless)
- Goal: ∞ gold (no limit)
- Max possible: Unlimited!
- Survival mode - lasts until death

### Total Score Formula
```
Total Score = Gold from Level 1 + Gold from Level 2 + Gold from Level 3
Example: 7 + 7 + 50 = 64 points
```

---

## 💎 Gold Mechanics

### Spawn Rate
- **Only 1 gold exists at a time**
- New gold spawns immediately after collection
- No delay, no cooldown

### Gold Value
- All gold pickups worth exactly 1 point
- No "special" gold or bonus pickups
- No level multipliers

### Visual Indicator
```
Dashboard shows:
  Level Gold: 5/7    ← Progress toward level goal
  Total Gold: 18     ← Your actual score
```

---

## 🎮 Score Display Locations

### 1. In-Game Dashboard (Left Sidebar)
```
✦ Gold
━━━━━━━━━━
  5/7
Total: 18
```

### 2. Game Over Screen
```
✦ Gold Plundered
━━━━━━━━━━━━━━━
     25
```

### 3. Leaderboard
```
Rank | Warrior        | Gold | Time
-----|----------------|------|------
  1  | 0x1234...5678  |  30  | 180s
  2  | 0xabcd...ef01  |  25  | 120s
```

---

## ❌ What Does NOT Affect Score

### Does NOT increase score:
- ❌ Level reached
- ❌ Time survived
- ❌ Health remaining
- ❌ Traps avoided
- ❌ Distance traveled
- ❌ Minotaur encounters

### Does NOT decrease score:
- ❌ Taking damage
- ❌ Triggering traps
- ❌ Time taken
- ❌ Deaths (previous runs)

**Only gold collection affects your score!**

---

## 🔢 Score Validation

### Code Implementation
```typescript
// Gold collection handler (App.tsx line ~371)
const handleGoldCollection = () => {
  setGoldTotal(t => t + 1);  // Always +1
  // ... other logic (difficulty scaling, etc)
};

// Score submission (App.tsx line ~484)
await leaderboardAPI.submitScore(
  walletAddress,
  goldTotal,  // Score = goldTotal (1 gold = 1 point)
  level,
  finalTime
);
```

### Database Storage
```sql
-- Supabase leaderboard table
CREATE TABLE leaderboard (
  score INTEGER NOT NULL,  -- Stores goldTotal
  ...
);
```

---

## 🎯 Score Milestones

| Score | Achievement | Description |
|-------|-------------|-------------|
| 7     | Novice      | Completed Level 1 |
| 14    | Warrior     | Completed Level 2 |
| 20+   | Champion    | Survived in Level 3 |
| 30+   | Legend      | Top-tier performance |
| 50+   | Master      | Elite player |
| 100+  | Immortal    | Nearly impossible! |

---

## 📊 Statistics

### Your Score Breakdown
When you die, you'll see:
```
Level Reached: 3
Gold Collected: 25   ← Your score
Time Survived: 145s  ← Tiebreaker only
```

### Global Stats
Can be queried from Supabase:
```sql
SELECT 
  COUNT(*) as total_games,
  MAX(score) as highest_score,
  AVG(score) as average_score
FROM leaderboard;
```

---

## 🎮 Pro Tips for High Scores

1. **Survive to Level 3** - No gold cap, unlimited scoring
2. **Speed matters on ties** - Faster runs rank higher with same score
3. **Take risks** - Each gold = 1 point, go for it!
4. **Learn trap patterns** - Avoid damage to survive longer
5. **Master Minotaur AI** - Escape efficiently to collect more gold

---

## ✅ Verification

### How to Confirm Scoring Works:
1. Play a game and collect exactly 10 gold
2. Die and check game over screen
3. Should show "Gold Plundered: 10"
4. Check leaderboard - your score should be 10
5. Check Supabase dashboard - `score` column should be 10

**If all match, scoring is working correctly!** ✅

---

## 🔒 Anti-Cheat Notes

### Current System:
- Client-side scoring (not validated)
- Scores submitted directly to Supabase
- No server-side verification

### Potential Improvements:
- Add checksum validation
- Server-side game state verification
- Rate limiting on score submissions
- Anomaly detection (impossibly high scores)

---

## Summary

**Simple, Fair, Transparent:**
- 1 Gold = 1 Point
- No Hidden Multipliers
- No Bonus Systems
- Pure Skill-Based Scoring

**Your score is your gold count. Nothing more, nothing less.** 💎

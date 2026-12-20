/**
 * Question pool for the laptop contest puzzle (/puzzle). SERVER ONLY: the
 * answers never go to the browser; the server marks every submission.
 *
 * Easy-to-medium puzzles that suit classes 1–10: number patterns, maths,
 * logic, riddles, science and GK, simple coding ideas and English.
 * Each visitor gets PUZZLE_QUESTION_COUNT random questions, with the options
 * shuffled for them. `answer` is the index of the correct option below.
 *
 * Editing: keep ids unique and never reuse an old id for a different question
 * (saved entries refer to questions by id). One clear correct answer only —
 * a prize is won on these, so no trick questions.
 */
export type PuzzleQuestion = { id: string; q: string; options: [string, string, string, string]; answer: 0 | 1 | 2 | 3 };

export const PUZZLE_QUESTIONS: PuzzleQuestion[] = [
  // ── Number patterns and maths ──
  { id: "p001", q: "What comes next? 2, 4, 6, 8, ?", options: ["9", "10", "12", "11"], answer: 1 },
  { id: "p002", q: "What comes next? 5, 10, 20, 40, ?", options: ["60", "80", "50", "100"], answer: 1 },
  { id: "p003", q: "What comes next? 1, 4, 9, 16, ?", options: ["20", "24", "25", "36"], answer: 2 },
  { id: "p004", q: "What comes next? 1, 1, 2, 3, 5, 8, ?", options: ["11", "12", "13", "15"], answer: 2 },
  { id: "p005", q: "What comes next? 3, 6, 9, 12, ?", options: ["14", "15", "16", "18"], answer: 1 },
  { id: "p006", q: "What comes next? 100, 90, 80, 70, ?", options: ["65", "60", "50", "75"], answer: 1 },
  { id: "p007", q: "What comes next? A, C, E, G, ?", options: ["H", "I", "J", "K"], answer: 1 },
  { id: "p008", q: "What comes next? Z, Y, X, W, ?", options: ["U", "V", "T", "S"], answer: 1 },
  { id: "p009", q: "What comes next? 2, 6, 12, 20, 30, ?", options: ["40", "42", "44", "36"], answer: 1 },
  { id: "p010", q: "What comes next? 1, 2, 4, 7, 11, ?", options: ["15", "16", "17", "14"], answer: 1 },
  { id: "p011", q: "How many sides does a hexagon have?", options: ["5", "6", "7", "8"], answer: 1 },
  { id: "p012", q: "How many minutes are there in 2 hours?", options: ["100", "120", "60", "200"], answer: 1 },
  { id: "p013", q: "What is 25 + 17?", options: ["32", "42", "52", "41"], answer: 1 },
  { id: "p014", q: "A farmer has 17 sheep. All but 9 run away. How many sheep are left?", options: ["8", "9", "17", "0"], answer: 1 },
  { id: "p015", q: "How many days are there in a leap year?", options: ["364", "365", "366", "367"], answer: 2 },
  { id: "p016", q: "Which number is bigger?", options: ["0.5", "0.45", "Both are equal", "Can't say"], answer: 0 },
  { id: "p017", q: "What is 15 × 4?", options: ["45", "50", "60", "64"], answer: 2 },
  { id: "p018", q: "What is half of a half?", options: ["1", "1/4", "1/2", "2"], answer: 1 },
  { id: "p019", q: "A clock shows exactly 3 o'clock. What is the angle between its two hands?", options: ["60°", "90°", "120°", "180°"], answer: 1 },
  { id: "p020", q: "If 5 pens cost ₹50, how much do 8 pens cost?", options: ["₹70", "₹80", "₹85", "₹90"], answer: 1 },
  { id: "p021", q: "What is the smallest prime number?", options: ["0", "1", "2", "3"], answer: 2 },
  { id: "p022", q: "How many zeros are there in one lakh (1,00,000)?", options: ["4", "5", "6", "7"], answer: 1 },
  { id: "p023", q: "How many zeros are there in one crore?", options: ["6", "7", "8", "9"], answer: 1 },
  { id: "p024", q: "The three angles of a triangle always add up to…", options: ["90°", "180°", "270°", "360°"], answer: 1 },
  { id: "p025", q: "What is 25% of 200?", options: ["25", "40", "50", "75"], answer: 2 },
  { id: "p026", q: "What is the square root of 144?", options: ["11", "12", "13", "14"], answer: 1 },
  { id: "p027", q: "What number does the Roman numeral X stand for?", options: ["5", "10", "50", "100"], answer: 1 },
  { id: "p028", q: "What number does the Roman numeral L stand for?", options: ["50", "100", "500", "5"], answer: 0 },
  { id: "p029", q: "A train leaves at 9:45 am and the journey takes 1 hour 30 minutes. When does it arrive?", options: ["10:75 am", "11:00 am", "11:15 am", "11:30 am"], answer: 2 },
  { id: "p030", q: "Ravi is older than Meena. Meena is older than Arjun. Who is the youngest?", options: ["Ravi", "Meena", "Arjun", "Can't tell"], answer: 2 },
  { id: "p031", q: "If today is Monday, what day will it be 3 days from now?", options: ["Wednesday", "Thursday", "Friday", "Tuesday"], answer: 1 },
  { id: "p032", q: "If yesterday was Saturday, what day will tomorrow be?", options: ["Sunday", "Monday", "Tuesday", "Friday"], answer: 1 },
  { id: "p033", q: "How many legs do 3 cows and 2 hens have altogether?", options: ["14", "16", "18", "20"], answer: 1 },
  { id: "p034", q: "How many legs does a spider have?", options: ["6", "8", "10", "4"], answer: 1 },
  { id: "p035", q: "Find the odd one out: 2, 4, 7, 8", options: ["2", "4", "7", "8"], answer: 2 },
  { id: "p036", q: "Find the odd one out:", options: ["Apple", "Mango", "Carrot", "Banana"], answer: 2 },
  { id: "p037", q: "Find the odd one out:", options: ["Circle", "Square", "Triangle", "Cube"], answer: 3 },
  { id: "p038", q: "Which number is both even and prime?", options: ["1", "2", "4", "9"], answer: 1 },
  { id: "p039", q: "Using BODMAS, what is 7 + 7 ÷ 7 + 7 × 7 − 7?", options: ["0", "50", "56", "49"], answer: 1 },
  { id: "p040", q: "What is 999 + 1?", options: ["1000", "9910", "1001", "10000"], answer: 0 },
  { id: "p041", q: "Which is heavier: 1 kg of cotton or 1 kg of iron?", options: ["Cotton", "Iron", "Both weigh the same", "Can't say"], answer: 2 },
  { id: "p042", q: "A bat and a ball cost ₹110 together. The bat costs ₹100 more than the ball. How much does the ball cost?", options: ["₹10", "₹5", "₹1", "₹15"], answer: 1 },
  { id: "p043", q: "If 3 cats catch 3 mice in 3 minutes, how many cats are needed to catch 100 mice in 100 minutes?", options: ["100", "3", "33", "300"], answer: 1 },
  { id: "p044", q: "How many seconds are there in one hour?", options: ["360", "3600", "6000", "600"], answer: 1 },
  { id: "p045", q: "What is the perimeter of a square with sides of 5 cm?", options: ["10 cm", "20 cm", "25 cm", "15 cm"], answer: 1 },
  { id: "p046", q: "What is the area of a rectangle 6 cm long and 4 cm wide?", options: ["10 sq cm", "20 sq cm", "24 sq cm", "28 sq cm"], answer: 2 },
  { id: "p047", q: "Which fraction is the largest?", options: ["1/2", "1/3", "1/4", "1/5"], answer: 0 },
  { id: "p048", q: "What comes next? 1, 3, 6, 10, 15, ?", options: ["20", "21", "22", "25"], answer: 1 },
  { id: "p049", q: "What comes next? 2, 3, 5, 7, 11, ?", options: ["12", "13", "14", "15"], answer: 1 },
  { id: "p050", q: "What comes next? 64, 32, 16, 8, ?", options: ["2", "4", "6", "0"], answer: 1 },

  // ── Riddles ──
  { id: "p051", q: "Riddle: What has keys but can't open locks?", options: ["A piano", "A door", "A map", "A box"], answer: 0 },
  { id: "p052", q: "Riddle: What has hands but cannot clap?", options: ["A clock", "A tree", "A chair", "A robot"], answer: 0 },
  { id: "p053", q: "Riddle: What gets wetter the more it dries?", options: ["A towel", "Water", "Ice", "The sun"], answer: 0 },
  { id: "p054", q: "Riddle: What has a neck but no head?", options: ["A bottle", "A snake", "A book", "A giraffe"], answer: 0 },
  { id: "p055", q: "Riddle: What goes up but never comes down?", options: ["Your age", "A ball", "A kite", "Rain"], answer: 0 },
  { id: "p056", q: "Riddle: What can you catch but never throw?", options: ["A cold", "A ball", "A frisbee", "A stone"], answer: 0 },
  { id: "p057", q: "Riddle: What has many teeth but cannot bite?", options: ["A comb", "A lion", "A shark", "A dog"], answer: 0 },
  { id: "p058", q: "Riddle: What has one eye but cannot see?", options: ["A needle", "A potato", "A camera", "A fish"], answer: 0 },
  { id: "p059", q: "Riddle: The more you take, the more you leave behind. What are they?", options: ["Footsteps", "Coins", "Sweets", "Photos"], answer: 0 },
  { id: "p060", q: "Riddle: What runs but never walks, and has a mouth but never talks?", options: ["A river", "A dog", "A car", "A clock"], answer: 0 },

  // ── Science and general knowledge ──
  { id: "p061", q: "Which planet is called the Red Planet?", options: ["Venus", "Mars", "Jupiter", "Saturn"], answer: 1 },
  { id: "p062", q: "Which is the largest planet in our solar system?", options: ["Earth", "Saturn", "Jupiter", "Neptune"], answer: 2 },
  { id: "p063", q: "Which gas do plants take in from the air to make food?", options: ["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"], answer: 1 },
  { id: "p064", q: "At what temperature does water boil at sea level?", options: ["50°C", "90°C", "100°C", "120°C"], answer: 2 },
  { id: "p065", q: "Which is the largest ocean on Earth?", options: ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"], answer: 2 },
  { id: "p066", q: "How many continents are there?", options: ["5", "6", "7", "8"], answer: 2 },
  { id: "p067", q: "What is the national animal of India?", options: ["Lion", "Tiger", "Elephant", "Peacock"], answer: 1 },
  { id: "p068", q: "What is the national bird of India?", options: ["Parrot", "Sparrow", "Peacock", "Eagle"], answer: 2 },
  { id: "p069", q: "Which organ pumps blood around our body?", options: ["Lungs", "Brain", "Heart", "Liver"], answer: 2 },
  { id: "p070", q: "Which is the hardest natural substance?", options: ["Gold", "Iron", "Diamond", "Granite"], answer: 2 },
  { id: "p071", q: "Which animal is called the 'Ship of the Desert'?", options: ["Horse", "Camel", "Elephant", "Donkey"], answer: 1 },
  { id: "p072", q: "How many bones are there in an adult human body?", options: ["106", "206", "306", "186"], answer: 1 },
  { id: "p073", q: "Which star is closest to the Earth?", options: ["The Sun", "Pole Star", "Sirius", "The Moon"], answer: 0 },
  { id: "p074", q: "Which instrument measures temperature?", options: ["Barometer", "Thermometer", "Speedometer", "Compass"], answer: 1 },
  { id: "p075", q: "Who wrote India's national anthem, 'Jana Gana Mana'?", options: ["Rabindranath Tagore", "Bankim Chandra Chatterjee", "Sarojini Naidu", "Mahatma Gandhi"], answer: 0 },
  { id: "p076", q: "Our skin makes which vitamin in sunlight?", options: ["Vitamin A", "Vitamin C", "Vitamin D", "Vitamin K"], answer: 2 },
  { id: "p077", q: "At what temperature does water freeze?", options: ["0°C", "10°C", "32°C", "−10°C"], answer: 0 },
  { id: "p078", q: "What do honey bees make?", options: ["Milk", "Honey", "Silk", "Paper"], answer: 1 },
  { id: "p079", q: "Which of these is NOT a mammal?", options: ["Whale", "Bat", "Shark", "Dolphin"], answer: 2 },
  { id: "p080", q: "How many colours are there in a rainbow?", options: ["5", "6", "7", "8"], answer: 2 },

  // ── Computers and coding ──
  { id: "p081", q: "What does CPU stand for?", options: ["Central Processing Unit", "Computer Power Unit", "Central Program Utility", "Control Panel Unit"], answer: 0 },
  { id: "p082", q: "Deep inside, a computer stores everything using…", options: ["Decimal numbers (0–9)", "Binary (only 0s and 1s)", "Roman numerals", "Fractions"], answer: 1 },
  { id: "p083", q: "The binary number 101 is equal to which normal number?", options: ["3", "5", "6", "101"], answer: 1 },
  { id: "p084", q: "A robot faces North and turns right two times. Which way is it facing now?", options: ["East", "South", "West", "North"], answer: 1 },
  { id: "p085", q: "A robot faces East and turns left once. Which way is it facing now?", options: ["North", "South", "West", "East"], answer: 0 },
  { id: "p086", q: "In a program, x = 5. Then x = x + 3. What is x now?", options: ["5", "3", "8", "53"], answer: 2 },
  { id: "p087", q: "A loop prints \"Hi\" 3 times. The whole loop runs 2 times. How many times is \"Hi\" printed?", options: ["3", "5", "6", "9"], answer: 2 },
  { id: "p088", q: "Which of these is a programming language?", options: ["Python", "Photoshop", "Chrome", "Windows"], answer: 0 },
  { id: "p089", q: "A step-by-step set of instructions to solve a problem is called…", options: ["An algorithm", "Hardware", "A monitor", "A keyboard"], answer: 0 },
  { id: "p090", q: "Rule: IF it is raining, take an umbrella, ELSE wear sunglasses. It is not raining. What do you do?", options: ["Take an umbrella", "Wear sunglasses", "Both", "Nothing"], answer: 1 },
  { id: "p091", q: "Sort these from smallest to largest: 7, 2, 9, 4. Which number comes third?", options: ["2", "4", "7", "9"], answer: 2 },
  { id: "p092", q: "Which key deletes the character to the LEFT of the cursor?", options: ["Backspace", "Shift", "Enter", "Tab"], answer: 0 },
  { id: "p093", q: "How many bits make one byte?", options: ["4", "8", "16", "10"], answer: 1 },
  { id: "p094", q: "Which of these is an INPUT device?", options: ["Keyboard", "Monitor", "Printer", "Speaker"], answer: 0 },
  { id: "p095", q: "What does 'www' stand for in a website address?", options: ["World Wide Web", "World Web Wide", "Wide World Web", "Web World Wide"], answer: 0 },

  // ── English and words ──
  { id: "p096", q: "Which word is the opposite of 'ancient'?", options: ["Old", "Modern", "Antique", "Ruined"], answer: 1 },
  { id: "p097", q: "Unscramble the letters PALPE to make a fruit:", options: ["Apple", "Grape", "Peach", "Lemon"], answer: 0 },
  { id: "p098", q: "Which word is spelled correctly?", options: ["Recieve", "Receive", "Receeve", "Riceive"], answer: 1 },
  { id: "p099", q: "What is the plural of 'child'?", options: ["Childs", "Children", "Childes", "Childrens"], answer: 1 },
  { id: "p100", q: "Which word means the same as 'happy'?", options: ["Sad", "Joyful", "Angry", "Tired"], answer: 1 },
];

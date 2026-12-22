import { transaction } from './db.js';

// The right answer is written first here to keep the list easy to check.
// Choices are shuffled when a quiz starts, so players never see that order.
export const categories = [
  {
    slug: 'javascript',
    name: 'JavaScript',
    seconds: 30,
    description: 'Types, functions, arrays and promises.',
    questions: [
      ['What does typeof null return?', ['"object"', '"null"', '"undefined"', '"number"'], 'An old quirk from the first version of JavaScript that was never changed.'],
      ['Which keyword declares a variable that cannot be reassigned?', ['const', 'let', 'var', 'static'], 'const stops reassignment, though an object it holds can still be changed.'],
      ['What is the result of [1, 2, 3].map(n => n * 2)?', ['[2, 4, 6]', '[1, 2, 3]', '12', '[1, 4, 9]'], 'map returns a new array with the function applied to each item.'],
      ['What does === check that == does not?', ['The type as well as the value', 'Only the value', 'Whether both are objects', 'Nothing, they are the same'], '== converts types before comparing; === does not.'],
      ['Which method turns a JSON string into a JavaScript value?', ['JSON.parse', 'JSON.stringify', 'JSON.toObject', 'Object.fromJSON'], 'JSON.stringify goes the other way.'],
      ['What does 0.1 + 0.2 === 0.3 give?', ['false', 'true', 'NaN', 'An error'], 'Decimals are stored in binary, so 0.1 + 0.2 is 0.30000000000000004.'],
      ['Which array method returns the first item that passes a test?', ['find', 'filter', 'some', 'indexOf'], 'filter returns every match, find returns only the first.'],
      ['What does an async function always return?', ['A Promise', 'undefined', 'A callback', 'The value directly'], 'Even return 5 becomes a Promise that resolves to 5.'],
      ['Which is true of arrow functions?', ['They do not have their own this', 'They can be called with new', 'They are hoisted like function declarations', 'They must always use braces'], 'Arrow functions take this from the code around them.'],
      ['What is the value of "5" + 3?', ['"53"', '8', '"8"', 'NaN'], 'With + and a string, JavaScript joins the values as text.'],
      ['Which of these is not a primitive type?', ['Array', 'string', 'boolean', 'bigint'], 'Arrays are objects.'],
      ['When does code in a finally block run?', ['Always, after try and any catch', 'Only when an error was thrown', 'Only when no error was thrown', 'Never inside async functions'], 'finally is for clean-up that must happen either way.']
    ]
  },
  {
    slug: 'web',
    name: 'Web basics',
    seconds: 25,
    description: 'HTML, CSS and how browsers talk to servers.',
    questions: [
      ['Which HTTP status code means "Not Found"?', ['404', '200', '500', '301'], '200 is OK, 301 is a permanent redirect and 500 is a server error.'],
      ['Which HTML element is the top-level heading?', ['<h1>', '<h6>', '<head>', '<header>'], '<head> holds page details and <header> is a page section.'],
      ['What does CSS stand for?', ['Cascading Style Sheets', 'Creative Style System', 'Computer Style Sheets', 'Colourful Style Syntax'], 'Cascading means later and more specific rules win.'],
      ['Which HTTP method is normally used for a form that changes data?', ['POST', 'GET', 'HEAD', 'OPTIONS'], 'GET should only read data, so it is safe to repeat.'],
      ['Which attribute describes an image for screen readers?', ['alt', 'title', 'src', 'label'], 'alt text is also shown when the image fails to load.'],
      ['Which CSS property changes the text colour?', ['color', 'font-color', 'text-color', 'foreground'], 'CSS uses the American spelling.'],
      ['What does a 500 status code mean?', ['Something went wrong on the server', 'The page has moved', 'You must log in', 'The request worked'], 'Codes from 500 to 599 are server errors.'],
      ['Which CSS layout arranges items in one row or one column?', ['Flexbox', 'Grid', 'Float', 'Table'], 'Grid works in rows and columns at the same time.'],
      ['What does HTTPS add to HTTP?', ['Encryption with TLS', 'Faster loading', 'Compression', 'Caching'], 'TLS stops others reading or changing the traffic.'],
      ['Which tag links an external stylesheet?', ['<link>', '<style>', '<script>', '<css>'], '<style> holds CSS written inside the page.'],
      ['What does the HttpOnly flag protect a cookie from?', ['Being read by JavaScript in the page', 'Being sent over HTTP', 'Expiring', 'Being sent to the server'], 'This makes the cookie harder to steal with an injected script.'],
      ['Which element should wrap the main navigation links?', ['<nav>', '<navigation>', '<links>', '<aside>'], '<nav> tells screen readers where the menu is.']
    ]
  },
  {
    slug: 'science',
    name: 'Science',
    seconds: 20,
    description: 'The body, chemistry and space.',
    questions: [
      ['What is the chemical symbol for gold?', ['Au', 'Ag', 'Gd', 'Go'], 'Au comes from aurum, the Latin word for gold. Ag is silver.'],
      ['Which gas do plants take in for photosynthesis?', ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'], 'Plants use carbon dioxide and water to make sugar, and give off oxygen.'],
      ['How many bones are in an adult human body?', ['206', '186', '212', '250'], 'Babies have more, but some join together as they grow.'],
      ['At sea level, water boils at what temperature?', ['100 °C', '90 °C', '80 °C', '120 °C'], 'Higher up, the air pressure is lower and water boils at a lower temperature.'],
      ['Which planet is closest to the Sun?', ['Mercury', 'Venus', 'Mars', 'Earth'], 'Venus is next, then Earth.'],
      ['Which part of a cell holds most of its DNA?', ['Nucleus', 'Ribosome', 'Cell membrane', 'Mitochondrion'], 'Mitochondria hold a small amount of their own DNA too.'],
      ['Which force keeps the planets moving around the Sun?', ['Gravity', 'Magnetism', 'Friction', 'Static electricity'], 'The Sun holds almost all the mass of the solar system.'],
      ['Which blood cells fight infection?', ['White blood cells', 'Red blood cells', 'Platelets', 'Plasma'], 'Red cells carry oxygen and platelets help blood clot.'],
      ['Roughly how fast does light travel in a vacuum?', ['300,000 km per second', '300 km per second', '30,000 km per hour', '3,000 km per second'], 'Light from the Sun reaches Earth in about eight minutes.'],
      ['Which organ pumps blood around the body?', ['Heart', 'Liver', 'Lungs', 'Kidneys'], 'An adult heart beats about 100,000 times a day.'],
      ['Which is the largest planet in our solar system?', ['Jupiter', 'Saturn', 'Neptune', 'Earth'], 'More than 1,000 Earths could fit inside Jupiter.'],
      ['What is the hardest natural material?', ['Diamond', 'Iron', 'Quartz', 'Granite'], 'Diamond is a form of pure carbon.']
    ]
  },
  {
    slug: 'africa',
    name: 'Nigeria and Africa',
    seconds: 20,
    description: 'Places, history and books from across the continent.',
    questions: [
      ['What is the capital of Nigeria?', ['Abuja', 'Lagos', 'Kano', 'Ibadan'], 'Abuja replaced Lagos as the capital in 1991.'],
      ['Which is the longest river in Africa?', ['Nile', 'Niger', 'Congo', 'Zambezi'], 'The Niger is the longest river in West Africa.'],
      ['In what year did Nigeria become independent?', ['1960', '1963', '1957', '1970'], 'Independence came on 1 October 1960. Nigeria became a republic in 1963.'],
      ['What is the currency of Nigeria?', ['Naira', 'Cedi', 'Rand', 'Shilling'], 'The cedi is used in Ghana and the rand in South Africa.'],
      ['Which is the largest country in Africa by area?', ['Algeria', 'Nigeria', 'Sudan', 'DR Congo'], 'Algeria became the largest when South Sudan became independent in 2011.'],
      ['Mount Kilimanjaro is in which country?', ['Tanzania', 'Kenya', 'Uganda', 'Ethiopia'], 'It is the highest mountain in Africa.'],
      ['Who wrote Things Fall Apart?', ['Chinua Achebe', 'Wole Soyinka', 'Chimamanda Ngozi Adichie', 'Ngũgĩ wa Thiong\'o'], 'It was published in 1958.'],
      ['Which Nigerian writer won the Nobel Prize in Literature in 1986?', ['Wole Soyinka', 'Chinua Achebe', 'Ben Okri', 'Buchi Emecheta'], 'He was the first African to win the prize.'],
      ['What is the capital of Ghana?', ['Accra', 'Kumasi', 'Lomé', 'Abidjan'], 'Lomé is the capital of Togo.'],
      ['Which two rivers meet at Lokoja?', ['Niger and Benue', 'Niger and Ogun', 'Benue and Cross', 'Osun and Niger'], 'Lokoja is the capital of Kogi State.'],
      ['Which desert covers much of North Africa?', ['Sahara', 'Kalahari', 'Namib', 'Gobi'], 'The Gobi is in Asia, and the Kalahari and Namib are in southern Africa.'],
      ['Lake Victoria is shared by Uganda, Kenya and which other country?', ['Tanzania', 'Rwanda', 'Ethiopia', 'Malawi'], 'It is the largest lake in Africa.']
    ]
  }
];

export function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM categories').get().n > 0) return 0;
  const addCategory = db.prepare('INSERT INTO categories (slug, name, description, seconds) VALUES (?, ?, ?, ?)');
  const addQuestion = db.prepare(
    'INSERT INTO questions (category_id, text, choices, answer, explanation) VALUES (?, ?, ?, 0, ?)'
  );
  return transaction(db, () => {
    let count = 0;
    for (const c of categories) {
      const { lastInsertRowid } = addCategory.run(c.slug, c.name, c.description, c.seconds);
      for (const [text, choices, explanation] of c.questions) {
        addQuestion.run(lastInsertRowid, text, JSON.stringify(choices), explanation);
        count++;
      }
    }
    return count;
  });
}

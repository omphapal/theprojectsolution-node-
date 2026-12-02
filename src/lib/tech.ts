/**
 * Technology knowledge base.
 *
 * General, verifiable technical guidance written for students. It describes what a
 * technology is and what it takes to learn it. It never describes a specific project's
 * implementation; project pages combine it with the real technology list of a record and
 * label it as general guidance.
 */

export type TechGroup = "Languages" | "Mobile" | "Web" | "AI & Data" | "Hardware & IoT" | "Databases" | "Blockchain";

export type Tech = {
  slug: string;
  name: string;
  group: TechGroup;
  /** One-sentence description for cards. */
  summary: string;
  /** Concepts a student practises when building with it. */
  learn: string[];
  /** What to be comfortable with before starting. */
  before: string[];
  /** Typical software/tools needed on a student's machine. */
  /** Software to install on a student machine. */
  setup: string[];
  /** Physical items needed (hardware technologies only). */
  kit?: string[];
  /** Questions examiners commonly ask about this technology. */
  viva: string[];
  docs: { label: string; url: string };
  /** Matches strings in a project's technology list. */
  match: RegExp;
  /** Matches topic-bank titles or categories (conservative). */
  topicMatch?: RegExp;
  /** Physical components — marks a project as hardware-based. */
  hardware?: boolean;
};

export const GROUPS: TechGroup[] = ["Languages", "Mobile", "Web", "AI & Data", "Hardware & IoT", "Databases", "Blockchain"];

export const TECH: Tech[] = [
  {
    slug: "python", name: "Python", group: "Languages",
    summary: "General-purpose language used for automation, data analysis, machine learning and desktop tools.",
    learn: ["Functions, modules and packages", "Virtual environments and pip", "File and exception handling", "Working with third-party libraries"],
    before: ["Variables, loops and conditions", "Basic command-line use"],
    setup: ["Python 3 interpreter", "A code editor such as VS Code", "pip / venv"],
    viva: ["Why did you choose Python for this project?", "What is a virtual environment and why use one?", "How are lists, tuples and dictionaries different?", "How does exception handling work in Python?"],
    docs: { label: "Python documentation", url: "https://docs.python.org/3/" },
    match: /python|django|flask|tkinter|streamlit|pandas|scikit|nltk|speechrecognition|pyttsx3|yfinance|opencv|keras|tensorflow|xgboost/i,
    topicMatch: /\bpython\b/i,
  },
  {
    slug: "java", name: "Java", group: "Languages",
    summary: "Object-oriented, strongly typed language used for Android apps and enterprise back ends.",
    learn: ["Classes, objects, inheritance and interfaces", "Collections framework", "Exception handling", "Event-driven programming"],
    before: ["Programming fundamentals", "Object-oriented concepts"],
    setup: ["JDK 17 or later", "Android Studio or IntelliJ IDEA"],
    viva: ["What are the four pillars of object-oriented programming?", "What is the difference between an interface and an abstract class?", "How does garbage collection work in Java?", "What is the difference between == and equals()?"],
    docs: { label: "Java documentation (dev.java)", url: "https://dev.java/learn/" },
    match: /\bjava\b(?!script)|android \(java\)/i,
    topicMatch: /\bjava\b(?!script)/i,
  },
  {
    slug: "kotlin", name: "Kotlin", group: "Languages",
    summary: "Modern, concise language recommended by Google for Android development.",
    learn: ["Null safety", "Data classes", "Coroutines for background work", "Extension functions"],
    before: ["Programming fundamentals", "Basic object-oriented concepts"],
    setup: ["Android Studio (includes Kotlin)"],
    viva: ["How does Kotlin's null safety prevent crashes?", "What is a data class?", "What are coroutines used for?"],
    docs: { label: "Kotlin documentation", url: "https://kotlinlang.org/docs/home.html" },
    match: /kotlin/i,
    topicMatch: /kotlin/i,
  },
  {
    slug: "javascript", name: "JavaScript", group: "Languages",
    summary: "The language of the web browser, also used on servers through Node.js.",
    learn: ["DOM manipulation and events", "Asynchronous code with promises and async/await", "Fetching data from APIs", "Modules"],
    before: ["HTML and CSS basics"],
    setup: ["A modern browser with developer tools", "Node.js for tooling"],
    viva: ["What is the difference between let, const and var?", "What is the event loop?", "How do promises and async/await relate?"],
    docs: { label: "MDN JavaScript guide", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide" },
    match: /javascript|react|node\.js|express|web3\.js/i,
    topicMatch: /javascript/i,
  },
  {
    slug: "php", name: "PHP", group: "Web",
    summary: "Server-side language widely used for database-backed websites and APIs.",
    learn: ["Handling forms and sessions", "Connecting to MySQL with prepared statements", "Building simple REST endpoints", "MVC structure (with Laravel)"],
    before: ["HTML forms", "Basic SQL"],
    setup: ["XAMPP or a similar PHP + MySQL stack", "Composer (for Laravel)"],
    viva: ["How do sessions work in PHP?", "What are prepared statements and why do they prevent SQL injection?", "What is the difference between GET and POST?"],
    docs: { label: "PHP manual", url: "https://www.php.net/manual/en/" },
    match: /\bphp\b|laravel/i,
    topicMatch: /\bphp\b/i,
  },
  {
    slug: "cpp", name: "C / C++", group: "Languages",
    summary: "Low-level languages used for embedded firmware, microcontrollers and performance-critical code.",
    learn: ["Pointers and memory", "Fixed-size data types", "Writing firmware loops", "Reading datasheets"],
    before: ["Programming fundamentals"],
    setup: ["A C/C++ compiler or the Arduino IDE"],
    viva: ["What is a pointer?", "What is the difference between the stack and the heap?", "Why is C/C++ used on microcontrollers?"],
    docs: { label: "C++ reference", url: "https://en.cppreference.com/" },
    match: /\barduino\b|\bc\+\+|\bc\/c\+\+/i,
    topicMatch: /\bc\+\+|embedded c/i,
  },
  {
    slug: "android", name: "Android", group: "Mobile",
    summary: "Google's mobile platform; apps are built in Android Studio with Java or Kotlin.",
    learn: ["Activities, fragments and the app lifecycle", "Layouts and RecyclerView", "Runtime permissions", "Background work and notifications"],
    before: ["Java or Kotlin basics", "Object-oriented concepts"],
    setup: ["Android Studio (includes the JDK and emulator)"], kit: ["An Android phone for testing (optional)"],
    viva: ["Explain the Android activity lifecycle.", "What is an Intent?", "How are runtime permissions requested?", "What is the AndroidManifest.xml file for?"],
    docs: { label: "Android developer guides", url: "https://developer.android.com/guide" },
    match: /android|alarmmanager|room db/i,
    topicMatch: /android/i,
  },
  {
    slug: "firebase", name: "Firebase", group: "Mobile",
    summary: "Google's app platform providing authentication, real-time databases and cloud storage.",
    learn: ["Authentication flows", "Firestore / Realtime Database data modelling", "Security rules", "Real-time listeners"],
    before: ["Android or web app basics", "JSON data structures"],
    setup: ["A Google account and Firebase project", "Firebase SDK in the app"],
    viva: ["How is Firestore different from a relational database?", "What are Firebase security rules?", "How does real-time synchronisation work?"],
    docs: { label: "Firebase documentation", url: "https://firebase.google.com/docs" },
    match: /firebase|firestore/i,
    topicMatch: /firebase/i,
  },
  {
    slug: "react", name: "React", group: "Web",
    summary: "JavaScript library for building interactive user interfaces from components.",
    learn: ["Components and props", "State and hooks", "Rendering lists and forms", "Calling APIs"],
    before: ["JavaScript (ES6+)", "HTML and CSS"],
    setup: ["Node.js and npm", "A browser with React DevTools"],
    viva: ["What is the virtual DOM?", "What is the difference between props and state?", "What does useEffect do?"],
    docs: { label: "React documentation", url: "https://react.dev/learn" },
    match: /\breact\b/i,
    topicMatch: /\breact\b/i,
  },
  {
    slug: "nodejs", name: "Node.js & Express", group: "Web",
    summary: "JavaScript on the server; Express adds routing for building REST APIs.",
    learn: ["Routing and middleware", "REST API design", "Authentication with tokens or sessions", "Connecting to databases"],
    before: ["JavaScript", "HTTP basics"],
    setup: ["Node.js LTS", "npm", "Postman or a similar API client"],
    viva: ["What is middleware in Express?", "What does non-blocking I/O mean?", "What are the main HTTP methods used in a REST API?"],
    docs: { label: "Node.js documentation", url: "https://nodejs.org/en/learn" },
    match: /node\.js|express/i,
    topicMatch: /node\.?js|mern/i,
  },
  {
    slug: "django", name: "Django", group: "Web",
    summary: "Python web framework with a built-in ORM, admin panel and authentication.",
    learn: ["Models and migrations", "Views, URLs and templates", "The Django admin", "Form validation"],
    before: ["Python", "HTML basics", "Basic SQL"],
    setup: ["Python 3", "pip install django"],
    viva: ["What is the MVT pattern?", "What is an ORM?", "What do migrations do?"],
    docs: { label: "Django documentation", url: "https://docs.djangoproject.com/" },
    match: /django/i,
    topicMatch: /django/i,
  },
  {
    slug: "flask", name: "Flask", group: "Web",
    summary: "Lightweight Python web framework, often used to serve machine-learning models.",
    learn: ["Routes and request handling", "Templates with Jinja", "Serving a trained model behind an endpoint"],
    before: ["Python", "HTML basics"],
    setup: ["Python 3", "pip install flask"],
    viva: ["How does Flask route a URL to a function?", "How did you load and serve the model?", "Flask vs Django: when would you choose each?"],
    docs: { label: "Flask documentation", url: "https://flask.palletsprojects.com/" },
    match: /flask/i,
    topicMatch: /flask/i,
  },
  {
    slug: "machine-learning", name: "Machine Learning (scikit-learn)", group: "AI & Data",
    summary: "Classical algorithms that learn patterns from labelled data to classify or predict.",
    learn: ["Train/test split and cross-validation", "Feature engineering", "Classification and regression models", "Accuracy, precision, recall and F1"],
    before: ["Python", "Basic statistics", "NumPy / pandas"],
    setup: ["Python 3", "Jupyter Notebook", "scikit-learn"],
    viva: ["What is overfitting and how do you detect it?", "Why split data into training and test sets?", "What is the difference between precision and recall?", "Why did you choose this algorithm?"],
    docs: { label: "scikit-learn user guide", url: "https://scikit-learn.org/stable/user_guide.html" },
    match: /scikit|xgboost|logistic regression|machine learning/i,
    topicMatch: /machine learning|\bml\b|prediction|predict|classification/i,
  },
  {
    slug: "deep-learning", name: "Deep Learning (TensorFlow / Keras)", group: "AI & Data",
    summary: "Neural networks for images, sequences and text, built with TensorFlow and its Keras API.",
    learn: ["Neural network layers", "CNNs for images", "LSTMs for sequences", "Training curves and overfitting"],
    before: ["Python", "Basic linear algebra", "Classical machine learning concepts"],
    setup: ["Python 3", "TensorFlow", "A GPU is helpful but not required for small datasets"],
    viva: ["What is a convolution layer?", "What does an activation function do?", "What is an epoch?", "Why use an LSTM for time-series data?"],
    docs: { label: "TensorFlow tutorials", url: "https://www.tensorflow.org/tutorials" },
    match: /tensorflow|keras|cnn|lstm/i,
    topicMatch: /deep learning|neural|cnn|lstm/i,
  },
  {
    slug: "opencv", name: "OpenCV", group: "AI & Data",
    summary: "Open-source computer-vision library for image processing and camera input.",
    learn: ["Reading frames from a camera", "Colour spaces and thresholding", "Face and object detection", "Drawing results on frames"],
    before: ["Python", "Basic image concepts (pixels, channels)"],
    setup: ["Python 3", "pip install opencv-python"], kit: ["A webcam"],
    viva: ["How is an image represented in OpenCV?", "Why convert images to grayscale?", "How does face detection differ from face recognition?"],
    docs: { label: "OpenCV tutorials", url: "https://docs.opencv.org/4.x/d9/df8/tutorial_root.html" },
    match: /opencv/i,
    topicMatch: /computer vision|opencv|image processing|face recognition|face detection/i,
  },
  {
    slug: "nlp", name: "Natural Language Processing", group: "AI & Data",
    summary: "Techniques for processing and classifying human language, such as NLTK and TF-IDF.",
    learn: ["Tokenisation and stop words", "TF-IDF vectorisation", "Text classification", "Evaluation on text datasets"],
    before: ["Python", "Classical machine learning concepts"],
    setup: ["Python 3", "NLTK or scikit-learn"],
    viva: ["What is TF-IDF?", "What is tokenisation?", "How do you handle stop words and why?"],
    docs: { label: "NLTK documentation", url: "https://www.nltk.org/" },
    match: /nltk|tf-idf|\bnlp\b|speechrecognition/i,
    topicMatch: /\bnlp\b|natural language|sentiment|chatbot|text/i,
  },
  {
    slug: "data-analysis", name: "Data Analysis (pandas)", group: "AI & Data",
    summary: "Loading, cleaning and visualising tabular data with pandas and Matplotlib.",
    learn: ["DataFrames", "Cleaning missing values", "Grouping and aggregation", "Plotting results"],
    before: ["Python"],
    setup: ["Python 3", "Jupyter Notebook", "pandas and Matplotlib"],
    viva: ["How did you handle missing data?", "What is a DataFrame?", "How did you choose your visualisations?"],
    docs: { label: "pandas getting started", url: "https://pandas.pydata.org/docs/getting_started/index.html" },
    match: /pandas|matplotlib|yfinance|streamlit/i,
    topicMatch: /data science|data analysis|analytics/i,
  },
  {
    slug: "arduino", name: "Arduino", group: "Hardware & IoT",
    summary: "Beginner-friendly microcontroller boards programmed in C/C++ through the Arduino IDE.",
    learn: ["Digital and analog I/O", "Reading sensors", "Driving relays, motors and displays", "Serial debugging"],
    before: ["Basic electronics (voltage, current, resistors)", "C/C++ basics"],
    setup: ["Arduino IDE"], kit: ["An Arduino board and USB cable", "Breadboard and jumper wires"],
    viva: ["What is the difference between setup() and loop()?", "What is PWM?", "How does an analog sensor reading work?", "Why might you need a pull-up resistor?"],
    docs: { label: "Arduino documentation", url: "https://docs.arduino.cc/" },
    match: /\barduino\b/i,
    topicMatch: /arduino/i,
    hardware: true,
  },
  {
    slug: "esp32", name: "ESP32 / ESP8266", group: "Hardware & IoT",
    summary: "Low-cost Wi-Fi microcontrollers (including NodeMCU boards) for connected IoT devices.",
    learn: ["Connecting to Wi-Fi", "Sending sensor data to the cloud", "MQTT or HTTP communication", "Controlling relays remotely"],
    before: ["Arduino basics", "Basic networking"],
    setup: ["Arduino IDE with the ESP board package"], kit: ["An ESP32 or NodeMCU board and USB cable", "Breadboard and jumper wires"],
    viva: ["Why use an ESP32 instead of an Arduino Uno?", "How does the device send data to the dashboard?", "What is MQTT?"],
    docs: { label: "ESP-IDF / ESP32 documentation", url: "https://docs.espressif.com/projects/esp-idf/en/latest/esp32/" },
    match: /esp32|esp8266|nodemcu/i,
    topicMatch: /esp32|esp8266|nodemcu/i,
    hardware: true,
  },
  {
    slug: "sensors", name: "Sensors & Actuators", group: "Hardware & IoT",
    summary: "Components such as IR, soil-moisture and relay modules that connect software to the physical world.",
    learn: ["Reading digital vs analog sensors", "Calibrating readings", "Switching loads safely with relays", "Wiring and power budgets"],
    before: ["Basic electronics"],
    setup: [], kit: ["The sensor and relay modules listed", "Multimeter (for checking wiring)"],
    viva: ["How does your sensor work physically?", "How did you calibrate it?", "Why is a relay needed to switch mains loads?"],
    docs: { label: "SparkFun tutorials", url: "https://learn.sparkfun.com/tutorials" },
    match: /sensor|relay|ir sensors/i,
    topicMatch: /sensor/i,
    hardware: true,
  },
  {
    slug: "raspberry-pi", name: "Raspberry Pi", group: "Hardware & IoT",
    summary: "Single-board Linux computer used for camera, automation and edge-computing projects.",
    learn: ["Linux basics", "GPIO programming in Python", "Running camera and vision workloads", "Headless setup over SSH"],
    before: ["Python", "Basic Linux commands"],
    setup: ["Raspberry Pi OS"], kit: ["Raspberry Pi board, microSD card and power supply"],
    viva: ["How is a Raspberry Pi different from an Arduino?", "What is GPIO?", "How did you power the board safely?"],
    docs: { label: "Raspberry Pi documentation", url: "https://www.raspberrypi.com/documentation/" },
    match: /raspberry/i,
    topicMatch: /raspberry/i,
    hardware: true,
  },
  {
    slug: "iot-platforms", name: "IoT Dashboards & Voice", group: "Hardware & IoT",
    summary: "Services like Blynk, web dashboards and voice assistants used to monitor and control devices.",
    learn: ["Device-to-cloud communication", "Building a monitoring dashboard", "Remote control and automation rules"],
    before: ["Microcontroller basics", "Basic networking"],
    setup: ["An account on the chosen IoT platform"],
    viva: ["How does data travel from the device to the dashboard?", "What happens if Wi-Fi drops?", "How is the device secured?"],
    docs: { label: "Blynk documentation", url: "https://docs.blynk.io/" },
    match: /blynk|web dashboard|google assistant/i,
    topicMatch: /\biot\b|smart home|home automation/i,
  },
  {
    slug: "mysql", name: "MySQL", group: "Databases",
    summary: "Widely used relational database; data lives in tables queried with SQL.",
    learn: ["Table design and normalisation", "Primary and foreign keys", "Joins", "Indexes"],
    before: ["Basic SQL (SELECT, INSERT, UPDATE)"],
    setup: ["MySQL Server or XAMPP", "MySQL Workbench or phpMyAdmin"],
    viva: ["What is normalisation?", "What is the difference between a primary and a foreign key?", "Explain an inner join.", "What is an index for?"],
    docs: { label: "MySQL reference manual", url: "https://dev.mysql.com/doc/refman/8.4/en/" },
    match: /mysql|sqlite/i,
    topicMatch: /\bsql\b|mysql|database/i,
  },
  {
    slug: "mongodb", name: "MongoDB", group: "Databases",
    summary: "Document database that stores JSON-like records; the 'M' in the MERN stack.",
    learn: ["Documents and collections", "Schema design with Mongoose", "Queries and indexes"],
    before: ["JavaScript", "JSON"],
    setup: ["MongoDB Community Server or Atlas", "MongoDB Compass"],
    viva: ["How is MongoDB different from MySQL?", "When would you embed vs reference documents?"],
    docs: { label: "MongoDB documentation", url: "https://www.mongodb.com/docs/" },
    match: /mongodb/i,
    topicMatch: /mongodb|mern/i,
  },
  {
    slug: "blockchain", name: "Blockchain (Solidity)", group: "Blockchain",
    summary: "Smart contracts on Ethereum written in Solidity, tested locally with Ganache or Truffle.",
    learn: ["Smart contracts and transactions", "Hashing and immutability", "Connecting a web front end with Web3.js", "Testing on a local chain"],
    before: ["JavaScript", "Basic cryptography concepts (hashing)"],
    setup: ["Node.js", "Ganache or Truffle", "MetaMask browser wallet"],
    viva: ["What is a smart contract?", "Why is a blockchain record tamper-evident?", "What is gas?", "Why use a local test network?"],
    docs: { label: "Solidity documentation", url: "https://docs.soliditylang.org/" },
    match: /solidity|ethereum|web3|truffle|blockchain/i,
    topicMatch: /blockchain/i,
  },
];

export const techBySlug = (slug: string) => TECH.find((t) => t.slug === slug);

/** Map a project's raw technology strings to knowledge-base entries. */
export function techsFor(raw: string[] = []): Tech[] {
  const joined = raw.join(" | ");
  return TECH.filter((t) => t.match.test(joined));
}

/** True when the listed technologies include physical components. */
export const isHardware = (raw: string[] = []) => techsFor(raw).some((t) => t.hardware);

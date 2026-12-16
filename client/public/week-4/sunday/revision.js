const questions = [
  {
    topic: "DOM",
    prompt: "Which method creates a new HTML element in JavaScript?",
    options: ["document.createElement()", "document.remove()", "array.forEach()"],
    answer: 0,
    explanation: "Use document.createElement() to create a node before adding it to the page.",
  },
  {
    topic: "Events and forms",
    prompt: "What does event.preventDefault() do in a form submit handler?",
    options: [
      "Stops the browser's default form submission and page reload",
      "Clears every form field",
      "Removes the submit event listener",
    ],
    answer: 0,
    explanation: "preventDefault() lets your handler validate or process the form without a page reload.",
  },
  {
    topic: "Fetch and async JavaScript",
    prompt: "What should you check after fetch() resolves before using response data?",
    options: [
      "response.ok, to confirm the HTTP request succeeded",
      "The length of the response URL",
      "Whether the browser is online using a timer",
    ],
    answer: 0,
    explanation: "Fetch can resolve for HTTP errors, so check response.ok before parsing or rendering data.",
  },
  {
    topic: "localStorage",
    prompt: "What does localStorage.getItem() return when a key has not been saved?",
    options: ["null", "An empty array", "The string 'undefined'"],
    answer: 0,
    explanation: "A missing key returns null; parse and validate stored values before using them.",
  },
  {
    topic: "Safe rendering and errors",
    prompt: "Which is the safer way to display text received from an API?",
    options: ["Set element.textContent", "Insert it with innerHTML", "Build markup with eval()"],
    answer: 0,
    explanation: "textContent treats API data as text instead of parsing it as HTML.",
  },
];

const quiz = document.querySelector("#revision-quiz");
const questionList = document.querySelector("#question-list");
const result = document.querySelector("#quiz-result");
const answerReview = document.querySelector("#answer-review");

questions.forEach((question, questionIndex) => {
  const fieldset = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = `${questionIndex + 1}. ${question.prompt}`;
  fieldset.append(legend);

  question.options.forEach((option, optionIndex) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `question-${questionIndex}`;
    input.value = String(optionIndex);
    input.required = true;

    label.append(input, document.createTextNode(option));
    fieldset.append(label);
  });

  questionList.append(fieldset);
});

quiz.addEventListener("submit", (event) => {
  event.preventDefault();

  const answers = new FormData(quiz);
  let score = 0;
  answerReview.replaceChildren();

  questions.forEach((question, questionIndex) => {
    const selectedAnswer = answers.get(`question-${questionIndex}`);
    if (selectedAnswer === String(question.answer)) {
      score += 1;
      return;
    }

    const reviewItem = document.createElement("li");
    reviewItem.textContent = `${question.topic}: ${question.explanation}`;
    answerReview.append(reviewItem);
  });

  result.textContent = `You scored ${score} out of ${questions.length}. ${
    score === questions.length
      ? "Excellent work - you reviewed every topic correctly."
      : "Review the topics below, then try again."
  }`;
});

quiz.addEventListener("reset", () => {
  result.textContent = "";
  answerReview.replaceChildren();
});

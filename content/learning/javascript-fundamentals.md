# JavaScript Fundamentals: A Complete Guide

Mastering the core concepts of JavaScript is essential for any web developer. Here's a comprehensive guide to the fundamentals.

## Variables and Data Types

### Variable Declarations
```javascript
// var (function-scoped, avoid in modern JS)
var oldWay = "Don't use this";

// let (block-scoped, can be reassigned)
let modernWay = "Use this for variables that change";

// const (block-scoped, cannot be reassigned)
const constantValue = "Use this for values that don't change";
```

### Data Types
JavaScript has 7 primitive data types:
- `string` - Text data
- `number` - Numeric data (including decimals)
- `boolean` - true/false values
- `undefined` - Variable declared but not assigned
- `null` - Intentional absence of value
- `symbol` - Unique identifier (ES6+)
- `bigint` - Large integers (ES2020+)

## Functions

### Function Declarations
```javascript
function greet(name) {
    return `Hello, ${name}!`;
}
```

### Function Expressions
```javascript
const greet = function(name) {
    return `Hello, ${name}!`;
};
```

### Arrow Functions (ES6+)
```javascript
const greet = (name) => `Hello, ${name}!`;

// With multiple parameters
const add = (a, b) => a + b;

// With block body
const complexFunction = (x) => {
    const result = x * 2;
    return result + 10;
};
```

## Objects and Arrays

### Object Literals
```javascript
const person = {
    name: 'John',
    age: 30,
    greet() {
        return `Hello, I'm ${this.name}`;
    }
};

// Accessing properties
console.log(person.name);        // Dot notation
console.log(person['age']);      // Bracket notation
```

### Array Methods
```javascript
const numbers = [1, 2, 3, 4, 5];

// Common array methods
numbers.push(6);                 // Add to end
numbers.pop();                   // Remove from end
numbers.unshift(0);             // Add to beginning
numbers.shift();                // Remove from beginning

// Higher-order functions
const doubled = numbers.map(n => n * 2);
const evens = numbers.filter(n => n % 2 === 0);
const sum = numbers.reduce((acc, n) => acc + n, 0);
```

## Control Flow

### Conditional Statements
```javascript
// if/else
if (age >= 18) {
    console.log('Adult');
} else if (age >= 13) {
    console.log('Teenager');
} else {
    console.log('Child');
}

// Ternary operator
const status = age >= 18 ? 'adult' : 'minor';

// Switch statement
switch (day) {
    case 'Monday':
        console.log('Start of work week');
        break;
    case 'Friday':
        console.log('TGIF!');
        break;
    default:
        console.log('Regular day');
}
```

### Loops
```javascript
// for loop
for (let i = 0; i < 5; i++) {
    console.log(i);
}

// for...of loop (ES6+)
for (const item of array) {
    console.log(item);
}

// for...in loop (for objects)
for (const key in object) {
    console.log(key, object[key]);
}

// while loop
let i = 0;
while (i < 5) {
    console.log(i);
    i++;
}
```

## Asynchronous JavaScript

### Promises
```javascript
// Creating a promise
const fetchData = () => {
    return new Promise((resolve, reject) => {
        // Simulate API call
        setTimeout(() => {
            resolve('Data received');
        }, 1000);
    });
};

// Using promises
fetchData()
    .then(data => console.log(data))
    .catch(error => console.error(error));
```

### Async/Await (ES2017+)
```javascript
// Async function
async function getData() {
    try {
        const data = await fetchData();
        console.log(data);
    } catch (error) {
        console.error(error);
    }
}
```

## DOM Manipulation

### Selecting Elements
```javascript
// Single element
const element = document.getElementById('myId');
const element = document.querySelector('.myClass');

// Multiple elements
const elements = document.querySelectorAll('.myClass');
```

### Modifying Elements
```javascript
// Changing content
element.textContent = 'New text';
element.innerHTML = '<strong>Bold text</strong>';

// Changing attributes
element.setAttribute('class', 'newClass');
element.style.color = 'red';

// Adding/removing classes
element.classList.add('newClass');
element.classList.remove('oldClass');
element.classList.toggle('active');
```

### Event Listeners
```javascript
// Adding event listeners
element.addEventListener('click', (event) => {
    console.log('Clicked!');
});

// Removing event listeners
element.removeEventListener('click', handlerFunction);
```

## ES6+ Features

### Destructuring
```javascript
// Array destructuring
const [first, second, ...rest] = [1, 2, 3, 4, 5];

// Object destructuring
const { name, age } = person;
const { name: personName, age: personAge } = person;
```

### Template Literals
```javascript
const name = 'John';
const age = 30;
const message = `Hello, my name is ${name} and I'm ${age} years old.`;
```

### Modules
```javascript
// Exporting
export const myFunction = () => { /* ... */ };
export default class MyClass { /* ... */ };

// Importing
import { myFunction } from './module.js';
import MyClass from './module.js';
import * as utils from './utils.js';
```

## Best Practices

1. **Use const by default**, let when reassignment is needed
2. **Prefer arrow functions** for short functions
3. **Use template literals** instead of string concatenation
4. **Handle errors** with try/catch or .catch()
5. **Use meaningful variable names**
6. **Keep functions small and focused**
7. **Use modern JavaScript features** when appropriate

## Common Pitfalls

1. **Hoisting**: Variables declared with `var` are hoisted
2. **this binding**: Arrow functions don't have their own `this`
3. **Type coercion**: JavaScript's loose typing can cause unexpected results
4. **Asynchronous behavior**: Understanding the event loop is crucial

## Resources for Further Learning

- [MDN JavaScript Guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide)
- [JavaScript.info](https://javascript.info/)
- [Eloquent JavaScript](https://eloquentjavascript.net/)
- [You Don't Know JS](https://github.com/getify/You-Dont-Know-JS)

---

*Keep practicing and building projects to solidify these concepts!*

"""Curated, idempotent assessment question bank.

Each entry is (question_text, explanation, [(option_text, is_correct), ...]).
Every question must have exactly four distinct options and exactly one correct
option. The seeder only inserts missing questions; it never overwrites existing
questions, options or user attempts.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AssessmentOption, AssessmentQuestion, Skill

DIFFICULTIES = ("beginner", "intermediate", "advanced")

QUESTION_BANK = {
    "python": {
        "beginner": [
            (
                "Which keyword is used to define a function in Python?",
                "`def` starts a function definition. `lambda` creates an anonymous function expression.",
                [("func", False), ("def", True), ("function", False), ("define", False)],
            ),
            (
                "What does `len([10, 20, 30])` return?",
                "`len` returns the number of items in the list, which is three.",
                [("2", False), ("3", True), ("4", False), ("An error", False)],
            ),
            (
                "Which built-in collection is designed as an unordered collection of unique elements?",
                "A `set` removes duplicate values. Lists and tuples can contain duplicates, and a dict stores key-value pairs.",
                [("list", False), ("tuple", False), ("set", True), ("dict", False)],
            ),
        ],
        "intermediate": [
            (
                "What does `list.append()` return?",
                "`append` mutates the list in place and returns `None`.",
                [
                    ("A new list", False),
                    ("None", True),
                    ("The appended item", False),
                    ("The list's length", False),
                ],
            ),
            (
                "When are default argument values evaluated in Python?",
                "Defaults are evaluated once when the function is defined. Mutable defaults can therefore be shared across calls; use `None` as a sentinel when needed.",
                [
                    ("On every function call", False),
                    ("Once when the function is defined", True),
                    ("Only when the argument is omitted", False),
                    ("At module import, for every call", False),
                ],
            ),
            (
                "What is the main purpose of a `with` statement when opening a file?",
                "A `with` block uses a context manager to guarantee cleanup, such as closing the file when the block exits, even if an exception occurs.",
                [
                    ("It compresses the file", False),
                    ("It guarantees cleanup such as closing the file when the block exits", True),
                    ("It makes the file read-only", False),
                    ("It prevents other processes from reading the file", False),
                ],
            ),
        ],
        "advanced": [
            (
                "What is the main effect of defining `__slots__` on a class?",
                "`__slots__` restricts which instance attributes are allowed and can reduce per-instance memory by avoiding a `__dict__`.",
                [
                    ("It makes every attribute immutable", False),
                    ("It restricts instance attributes and can reduce per-instance memory", True),
                    ("It enables multiple inheritance", False),
                    ("It makes methods run asynchronously", False),
                ],
            ),
            (
                "In `asyncio`, what does `await` do to the current coroutine?",
                "`await` suspends the coroutine until the awaitable completes, allowing the event loop to run other tasks in the meantime.",
                [
                    ("It blocks the entire event loop thread", False),
                    ("It suspends the coroutine until the awaitable completes, letting the loop run other work", True),
                    ("It starts a new operating-system thread", False),
                    ("It cancels the awaitable", False),
                ],
            ),
            (
                "What does the CPython global interpreter lock (GIL) prevent?",
                "The GIL serializes Python bytecode execution in a single process. Multiprocessing and some C extensions can still run work in parallel.",
                [
                    ("Multiple processes from running at once", False),
                    ("Multiple threads from executing Python bytecode at the same time", True),
                    ("Asynchronous I/O operations", False),
                    ("Garbage collection from running", False),
                ],
            ),
        ],
    },
    "java": {
        "beginner": [
            (
                "Which keyword is used for a class to inherit from another class?",
                "`extends` creates a subclass. `implements` is used for interfaces.",
                [
                    ("implements", False),
                    ("extends", True),
                    ("inherits", False),
                    ("super", False),
                ],
            ),
            (
                "Which is the conventional entry point for a Java application?",
                "The JVM looks for `public static void main(String[] args)`.",
                [
                    ("public void main(String args)", False),
                    ("public static void main(String[] args)", True),
                    ("static int main(String[] args)", False),
                    ("private static void main()", False),
                ],
            ),
            (
                "Which of these is a Java primitive type?",
                "`int` is a primitive. `String`, `Integer` and `ArrayList` are reference types.",
                [("String", False), ("Integer", False), ("int", True), ("ArrayList", False)],
            ),
        ],
        "intermediate": [
            (
                "For objects, what does the `==` operator compare by default?",
                "`==` compares references for objects. Use `.equals()` for logical equality when the class overrides it.",
                [
                    ("Object contents using equals", False),
                    ("Reference identity", True),
                    ("Hash codes", False),
                    ("Class names", False),
                ],
            ),
            (
                "What does the `final` keyword mean on a local variable?",
                "`final` prevents reassignment after initialization. On classes it prevents inheritance; on methods it prevents overriding.",
                [
                    ("The variable cannot be reassigned", True),
                    ("The variable is always null", False),
                    ("The variable is thread-local", False),
                    ("The variable is removed by the compiler", False),
                ],
            ),
            (
                "Which collection type stores key-value pairs?",
                "`HashMap` maps keys to values. `ArrayList` and `LinkedList` are lists, and `HashSet` stores unique elements.",
                [("ArrayList", False), ("HashSet", False), ("HashMap", True), ("LinkedList", False)],
            ),
        ],
        "advanced": [
            (
                "What does `volatile` guarantee for a Java field?",
                "`volatile` ensures visibility of writes across threads, but compound operations such as increment are still not atomic.",
                [
                    ("Atomic increments", False),
                    ("Visibility of writes across threads, but not atomicity of compound operations", True),
                    ("Mutual exclusion between threads", False),
                    ("That the field is immutable", False),
                ],
            ),
            (
                "In Java garbage collection, what is a 'live' object?",
                "The collector treats an object as live when it is reachable from a GC root.",
                [
                    ("An object with a finalizer", False),
                    ("An object reachable from a GC root", True),
                    ("An object in the old generation", False),
                    ("An object that implements Serializable", False),
                ],
            ),
            (
                "What does `CompletableFuture.thenApply` do?",
                "`thenApply` transforms a successful result into a new value. `thenCompose` flattens nested futures, and `handle` deals with errors.",
                [
                    ("Runs a task on a new thread", False),
                    ("Transforms a successful result into a new value", True),
                    ("Handles exceptions and recovers", False),
                    ("Blocks until the future completes", False),
                ],
            ),
        ],
    },
    "javascript": {
        "beginner": [
            (
                "Which declaration creates a block-scoped variable that can be reassigned?",
                "`let` is block-scoped and reassignable. `const` is block-scoped but cannot be reassigned.",
                [("var", False), ("let", True), ("const", False), ("function", False)],
            ),
            (
                "What does the strict equality operator `===` compare?",
                "`===` compares both value and type without coercion. `==` performs type coercion.",
                [
                    ("Value only", False),
                    ("Type only", False),
                    ("Value and type without coercion", True),
                    ("Reference identity only", False),
                ],
            ),
            (
                "Which array method adds an item to the end?",
                "`push` adds to the end. `pop` removes from the end, `shift` removes from the start, and `unshift` adds to the start.",
                [("pop", False), ("shift", False), ("push", True), ("unshift", False)],
            ),
        ],
        "intermediate": [
            (
                "What is a closure in JavaScript?",
                "A closure is a function that keeps access to variables from its lexical scope even after the outer function has returned.",
                [
                    ("A function that has no parameters", False),
                    ("A function that keeps access to variables from its lexical scope after the outer function returns", True),
                    ("A way to close a browser tab", False),
                    ("A function that runs only once", False),
                ],
            ),
            (
                "What does `Array.prototype.map` return?",
                "`map` returns a new array containing the callback's return value for each element; it does not mutate the original.",
                [
                    ("The original array, mutated", False),
                    ("A new array with the callback's return value for each element", True),
                    ("The first matching element", False),
                    ("A boolean", False),
                ],
            ),
            (
                "What is the main role of the JavaScript event loop?",
                "The event loop schedules queued callbacks when the call stack is empty.",
                [
                    ("Compiling JavaScript to machine code", False),
                    ("Managing memory allocation", False),
                    ("Scheduling queued callbacks when the call stack is empty", True),
                    ("Creating a thread per event", False),
                ],
            ),
        ],
        "advanced": [
            (
                "What happens when one promise passed to `Promise.all` rejects?",
                "`Promise.all` rejects as soon as any input rejects. `Promise.allSettled` waits for every result instead.",
                [
                    ("The returned promise waits for all others", False),
                    ("The returned promise rejects with that reason", True),
                    ("The rejection is ignored", False),
                    ("The returned promise resolves with partial results", False),
                ],
            ),
            (
                "In the browser event loop, when do microtasks run?",
                "After the current call stack empties, the microtask queue is drained before the next macrotask.",
                [
                    ("After every macrotask, before the next macrotask", True),
                    ("Only on page load", False),
                    ("Before the current call stack finishes", False),
                    ("Only when `setTimeout` is used", False),
                ],
            ),
            (
                "What does `Object.freeze(obj)` guarantee?",
                "`Object.freeze` is shallow: top-level properties cannot be added, changed or removed, but nested objects must be frozen separately.",
                [
                    ("A deep freeze of nested objects", False),
                    ("Top-level properties cannot be added, changed, or removed", True),
                    ("The object cannot be garbage-collected", False),
                    ("The object's prototype is removed", False),
                ],
            ),
        ],
    },
    "html": {
        "beginner": [
            (
                "Which element represents the most important heading on a page?",
                "`<h1>` is the highest-level heading. `<head>` and `<title>` are document metadata, not page headings.",
                [("<h6>", False), ("<head>", False), ("<h1>", True), ("<title>", False)],
            ),
            (
                "Which attribute specifies the destination URL of a link?",
                "`href` holds the link destination. `src` is used for embedded resources such as images.",
                [("src", False), ("href", True), ("action", False), ("target", False)],
            ),
            (
                "Which element creates a numbered (ordered) list?",
                "`<ol>` creates an ordered list. `<ul>` creates an unordered list, and `<li>` is a list item.",
                [("<ul>", False), ("<ol>", True), ("<dl>", False), ("<li>", False)],
            ),
        ],
        "intermediate": [
            (
                "What is the main purpose of a `<label>` element associated with a form control?",
                "A label gives the control an accessible name and expands its click target.",
                [
                    ("It styles the control", False),
                    ("It gives the control an accessible name and expands its click target", True),
                    ("It validates the control", False),
                    ("It submits the form", False),
                ],
            ),
            (
                "Which element is the semantic landmark for the main content of a page?",
                "A page should normally have one `<main>` landmark. It helps assistive technology skip repeated content.",
                [("<div>", False), ("<main>", True), ("<section>", False), ("<article>", False)],
            ),
            (
                "What does the `required` attribute on an input do?",
                "In supporting browsers, `required` blocks form submission while the field is empty. It is client-side validation, not a replacement for server checks.",
                [
                    ("Validates the value on the server", False),
                    ("Prevents form submission while the field is empty in supporting browsers", True),
                    ("Sets a default value", False),
                    ("Makes the field read-only", False),
                ],
            ),
        ],
        "advanced": [
            (
                "What does `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` do?",
                "It tells mobile browsers to match the layout viewport to the device width and start at 100% zoom.",
                [
                    ("Sets the page's character encoding", False),
                    ("Tells mobile browsers to match the layout viewport to the device width and start at 100% zoom", True),
                    ("Loads a responsive stylesheet", False),
                    ("Disables pinch zoom", False),
                ],
            ),
            (
                "What is the difference between `defer` and `async` on a script?",
                "`defer` preserves document order and runs after parsing; `async` runs as soon as the script is available.",
                [
                    ("Both block parsing", False),
                    ("`defer` preserves order and runs after parsing; `async` runs as soon as it is available", True),
                    ("`async` preserves order; `defer` does not", False),
                    ("They are identical", False),
                ],
            ),
            (
                "Which practice best supports keyboard-only navigation?",
                "Native interactive elements have built-in keyboard behavior. Visible focus styles keep the current position clear.",
                [
                    ("Using clickable `<div>` elements", False),
                    ("Using native interactive elements and visible focus styles", True),
                    ("Adding positive `tabindex` values to every element", False),
                    ("Hiding the focus outline", False),
                ],
            ),
        ],
    },
    "css": {
        "beginner": [
            (
                "Which property sets the color of text?",
                "`color` sets the foreground text color. `background-color` sets the element background.",
                [("background-color", False), ("color", True), ("font-color", False), ("text-decoration", False)],
            ),
            (
                "Which selector targets elements with `class=\"card\"`?",
                "A class selector begins with a dot, for example `.card`. `#card` targets an id.",
                [("#card", False), (".card", True), ("card", False), ("*card", False)],
            ),
            (
                "Which property adds space inside an element's border?",
                "`padding` adds space inside the border. `margin` adds space outside it.",
                [("margin", False), ("padding", True), ("border", False), ("gap", False)],
            ),
        ],
        "intermediate": [
            (
                "What does `display: flex` primarily enable on a container?",
                "Flexbox provides one-dimensional layout with alignment and distribution controls for its children.",
                [
                    ("A two-dimensional grid layout", False),
                    ("One-dimensional layout with alignment and distribution controls", True),
                    ("Automatic responsive images", False),
                    ("A fixed table layout", False),
                ],
            ),
            (
                "Which property controls the stacking order of positioned elements?",
                "`z-index` controls stacking order for positioned elements and other elements that create a stacking context.",
                [("order", False), ("z-index", True), ("layer", False), ("stack", False)],
            ),
            (
                "What does `box-sizing: border-box` change?",
                "With `border-box`, an element's declared width and height include padding and border.",
                [
                    ("It removes margins", False),
                    ("Width and height include padding and border", True),
                    ("It disables borders", False),
                    ("It makes the element inline", False),
                ],
            ),
        ],
        "advanced": [
            (
                "Which selector has the higher specificity: `#nav .item` or `nav ul li a`?",
                "An ID contributes 1-0-0, so `#nav .item` is (1,1,0). The element chain `nav ul li a` is (0,0,4).",
                [
                    ("`nav ul li a`", False),
                    ("`#nav .item`", True),
                    ("They are equal", False),
                    ("Specificity does not apply to these selectors", False),
                ],
            ),
            (
                "Which of these creates a new stacking context?",
                "A positioned element with a `z-index` other than `auto` creates a stacking context. Opacity below 1 and transforms also do.",
                [
                    ("`position: static`", False),
                    ("`opacity: 1`", False),
                    ("`position: relative; z-index: 1`", True),
                    ("`display: block`", False),
                ],
            ),
            (
                "What is the purpose of CSS custom properties (variables)?",
                "Custom properties store reusable values that participate in the cascade and inheritance.",
                [
                    ("They are only processed by preprocessors", False),
                    ("They store reusable values that participate in the cascade and inheritance", True),
                    ("They animate elements automatically", False),
                    ("They replace the need for classes", False),
                ],
            ),
        ],
    },
    "postgresql": {
        "beginner": [
            (
                "Which SQL statement retrieves rows from a table?",
                "`SELECT` reads rows. `INSERT`, `UPDATE` and `DELETE` modify data.",
                [("INSERT", False), ("UPDATE", False), ("SELECT", True), ("DELETE", False)],
            ),
            (
                "Which clause filters individual rows before grouping?",
                "`WHERE` filters rows before grouping. `HAVING` filters groups after aggregation.",
                [("HAVING", False), ("WHERE", True), ("ORDER BY", False), ("LIMIT", False)],
            ),
            (
                "Which PostgreSQL type stores true/false values?",
                "PostgreSQL has a native `boolean` type for true/false values.",
                [("integer", False), ("boolean", True), ("bit", False), ("char", False)],
            ),
        ],
        "intermediate": [
            (
                "What is the difference between `WHERE` and `HAVING`?",
                "`WHERE` filters rows before grouping; `HAVING` filters groups after grouping.",
                [
                    ("They are interchangeable", False),
                    ("`WHERE` filters rows before grouping; `HAVING` filters groups after grouping", True),
                    ("`HAVING` runs before `WHERE`", False),
                    ("`WHERE` only works with joins", False),
                ],
            ),
            (
                "What does an `INNER JOIN` return?",
                "An inner join returns only rows with matching keys in both tables.",
                [
                    ("All rows from the left table", False),
                    ("All rows from both tables", False),
                    ("Only rows with matching keys in both tables", True),
                    ("The Cartesian product of both tables", False),
                ],
            ),
            (
                "What does `NULL = NULL` evaluate to in SQL?",
                "SQL uses three-valued logic, so comparing two nulls yields `NULL` (unknown). Use `IS NULL` to test for null.",
                [("true", False), ("false", False), ("NULL (unknown)", True), ("A syntax error", False)],
            ),
        ],
        "advanced": [
            (
                "What is an index primarily used for?",
                "An index speeds up reads at the cost of storage and write overhead. Unique indexes can also enforce uniqueness.",
                [
                    ("Guaranteeing ACID transactions", False),
                    ("Speeding up reads at the cost of storage and write overhead", True),
                    ("Compressing table data", False),
                    ("Replicating rows to other nodes", False),
                ],
            ),
            (
                "How does `EXPLAIN ANALYZE` differ from `EXPLAIN`?",
                "`EXPLAIN ANALYZE` executes the query and reports actual runtime and row counts, while `EXPLAIN` only shows the planned approach.",
                [
                    ("It only estimates cost", False),
                    ("It executes the query and reports actual runtime and row counts", True),
                    ("It analyzes table statistics only", False),
                    ("It caches the query plan", False),
                ],
            ),
            (
                "What is the main benefit of PostgreSQL's MVCC (multi-version concurrency control)?",
                "MVCC lets readers see a consistent snapshot without blocking writers, and vice versa.",
                [
                    ("It makes every query serializable", False),
                    ("Readers see a consistent snapshot and do not block writers", True),
                    ("It removes the need for indexes", False),
                    ("It automatically shards tables", False),
                ],
            ),
        ],
    },
    "git": {
        "beginner": [
            (
                "Which command records staged changes as a commit?",
                "`git commit` records the staged snapshot. `git add` stages changes first.",
                [("git add", False), ("git commit", True), ("git push", False), ("git status", False)],
            ),
            (
                "Which command shows the state of the working tree and staging area?",
                "`git status` reports staged, unstaged and untracked changes.",
                [("git log", False), ("git status", True), ("git diff", False), ("git show", False)],
            ),
            (
                "What is a Git commit?",
                "A commit is a snapshot of staged changes with metadata and a parent commit.",
                [
                    ("A copy of the remote repository", False),
                    ("A snapshot of staged changes with metadata and a parent commit", True),
                    ("A branch name", False),
                    ("A tag", False),
                ],
            ),
        ],
        "intermediate": [
            (
                "How does `git fetch` differ from `git pull`?",
                "`git fetch` downloads updates without integrating them; `git pull` fetches and then integrates, usually by merging or rebasing.",
                [
                    ("They are identical", False),
                    ("`git fetch` downloads updates without integrating them; `git pull` fetches and then integrates", True),
                    ("`git pull` only downloads; `git fetch` merges", False),
                    ("`git fetch` deletes local branches", False),
                ],
            ),
            (
                "What does `git merge` do?",
                "`git merge` combines the histories of two branches, producing a fast-forward or a merge commit.",
                [
                    ("Rewrites commit history", False),
                    ("Combines the histories of two branches", True),
                    ("Deletes the source branch", False),
                    ("Uploads commits to a remote", False),
                ],
            ),
            (
                "What is a merge conflict?",
                "A merge conflict occurs when Git cannot automatically reconcile competing changes.",
                [
                    ("A network error during push", False),
                    ("A situation where Git cannot automatically reconcile competing changes", True),
                    ("A missing commit", False),
                    ("A permission error", False),
                ],
            ),
        ],
        "advanced": [
            (
                "What does `git rebase` do?",
                "`git rebase` reapplies commits onto a new base, creating new commit IDs and rewriting history.",
                [
                    ("Merges two branches with a merge commit", False),
                    ("Reapplies commits onto a new base, creating new commit IDs", True),
                    ("Reverts the last commit", False),
                    ("Deletes untracked files", False),
                ],
            ),
            (
                "What is `git reflog` most useful for?",
                "The reflog records where HEAD and branch references have pointed, which helps recover commits after history changes.",
                [
                    ("Listing remote branches", False),
                    ("Recovering lost commits or references after history changes", True),
                    ("Viewing a file's blame history", False),
                    ("Signing commits", False),
                ],
            ),
            (
                "What does `git cherry-pick <commit>` do?",
                "`cherry-pick` applies the changes from a specific commit onto the current branch as a new commit.",
                [
                    ("Merges an entire branch", False),
                    ("Applies the changes from a specific commit onto the current branch", True),
                    ("Reverts a commit", False),
                    ("Creates a tag", False),
                ],
            ),
        ],
    },
    "machine learning": {
        "beginner": [
            (
                "What is supervised learning?",
                "Supervised learning uses labeled examples to learn a mapping from inputs to outputs.",
                [
                    ("Learning from unlabeled data", False),
                    ("Learning from labeled examples", True),
                    ("Learning only from rewards", False),
                    ("Writing explicit rules by hand", False),
                ],
            ),
            (
                "What is overfitting?",
                "An overfitted model fits the training data too closely and generalizes poorly to new data.",
                [
                    ("The model performs poorly on both training and test data", False),
                    ("The model fits training data too closely and generalizes poorly", True),
                    ("The model is too simple", False),
                    ("The model has no parameters", False),
                ],
            ),
            (
                "Which task is a classification problem?",
                "Predicting whether an email is spam or not spam assigns a discrete class label.",
                [
                    ("Predicting a house price", False),
                    ("Predicting whether an email is spam or not spam", True),
                    ("Clustering customers without labels", False),
                    ("Reducing dimensionality", False),
                ],
            ),
        ],
        "intermediate": [
            (
                "Why is a train/test split used?",
                "A held-out test set estimates performance on data the model has not seen during training.",
                [
                    ("To speed up training", False),
                    ("To estimate performance on data the model has not seen", True),
                    ("To increase the number of labels", False),
                    ("To normalize features", False),
                ],
            ),
            (
                "What does regularization do?",
                "Regularization penalizes model complexity to reduce overfitting.",
                [
                    ("Increases model complexity", False),
                    ("Penalizes complexity to reduce overfitting", True),
                    ("Removes the need for a test set", False),
                    ("Speeds up inference only", False),
                ],
            ),
            (
                "Which metric is usually more informative than accuracy on an imbalanced classification problem?",
                "F1 balances precision and recall. Accuracy can look high when the majority class dominates.",
                [("Mean squared error", False), ("F1 score", True), ("R-squared", False), ("Learning rate", False)],
            ),
        ],
        "advanced": [
            (
                "What is cross-validation used for?",
                "Cross-validation rotates validation folds to give a more reliable estimate of generalization performance.",
                [
                    ("Training on all data without a holdout", False),
                    ("Estimating generalization performance by rotating validation folds", True),
                    ("Selecting features only", False),
                    ("Eliminating the need for hyperparameters", False),
                ],
            ),
            (
                "What is data leakage?",
                "Data leakage occurs when training uses information that would not be available at prediction time, inflating measured performance.",
                [
                    ("Losing training data", False),
                    ("Using information during training that would not be available at prediction time", True),
                    ("A type of regularization", False),
                    ("Encrypting the dataset", False),
                ],
            ),
            (
                "In gradient boosting, what does each new tree primarily learn to predict?",
                "Each tree is fitted to the negative gradient of the loss, which is the residual for squared error.",
                [
                    ("Random noise", False),
                    ("The residual errors of the current ensemble", True),
                    ("The original labels exactly", False),
                    ("The input features", False),
                ],
            ),
        ],
    },
}


def _validate_bank() -> None:
    for skill_key, levels in QUESTION_BANK.items():
        for difficulty, questions in levels.items():
            if difficulty not in DIFFICULTIES:
                raise ValueError(f"Invalid difficulty for {skill_key}: {difficulty}")
            if not questions:
                raise ValueError(f"No questions for {skill_key}/{difficulty}")
            for question_text, explanation, options in questions:
                if not question_text.strip() or not explanation.strip():
                    raise ValueError(f"Blank question or explanation for {skill_key}")
                if len(options) != 4:
                    raise ValueError(
                        f"Question must have four options: {question_text}"
                    )
                if len({text for text, _ in options}) != 4:
                    raise ValueError(f"Duplicate option text: {question_text}")
                if sum(1 for _, correct in options if correct) != 1:
                    raise ValueError(
                        f"Question must have exactly one correct option: {question_text}"
                    )


def seed_assessment_bank(session: Session) -> dict:
    """Insert missing questions and options. Existing rows are never changed."""
    _validate_bank()

    added_questions = 0
    added_options = 0
    skipped_skills = []

    for normalized_name, levels in QUESTION_BANK.items():
        skill = session.scalar(
            select(Skill).where(Skill.normalized_name == normalized_name)
        )
        if skill is None:
            skipped_skills.append(normalized_name)
            continue

        for difficulty, questions in levels.items():
            for question_text, explanation, options in questions:
                existing = session.scalar(
                    select(AssessmentQuestion.id).where(
                        AssessmentQuestion.skill_id == skill.id,
                        AssessmentQuestion.difficulty == difficulty,
                        AssessmentQuestion.question_text == question_text,
                    )
                )
                if existing is not None:
                    continue

                question = AssessmentQuestion(
                    skill_id=skill.id,
                    question_text=question_text,
                    difficulty=difficulty,
                    explanation=explanation,
                    is_active=True,
                )
                session.add(question)
                session.flush()
                for display_order, (option_text, is_correct) in enumerate(
                    options, start=1
                ):
                    session.add(
                        AssessmentOption(
                            question_id=question.id,
                            option_text=option_text,
                            display_order=display_order,
                            is_correct=is_correct,
                        )
                    )
                added_questions += 1
                added_options += len(options)

    session.commit()
    return {
        "questions_added": added_questions,
        "options_added": added_options,
        "skipped_skills": skipped_skills,
    }

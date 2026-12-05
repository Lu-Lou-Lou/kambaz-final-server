# Kambaz backend API contract

All API paths below are relative to `/api`. Send JSON for requests with a body. Successful reads and writes return HTTP 200 with the JSON object or array directly. Signout and deletes return HTTP 200 with a plain-text status body.

## Authentication and sessions

| Method and path | Request | Response |
| --- | --- | --- |
| `POST /users/signup` | `{ username, password }` | New student profile and session cookie |
| `POST /users/signin` | `{ username, password }` | Profile and session cookie |
| `GET /users/profile` | Session cookie | Current profile with `Cache-Control: no-store` |
| `PUT /users/:userId` | Partial profile fields | Updated profile. The ID must match the session user. |
| `POST /users/signout` | No body | Destroys the session and clears the cookie |

Profiles expose `_id`, `username`, `firstName`, `lastName`, `email`, `role`, `loginId`, `section`, `lastActivity`, `totalActivity`, and `dob` when present. Passwords are excluded. Editable fields are `username`, `password`, `firstName`, `lastName`, `email`, and `dob`. A blank password in a profile update leaves it unchanged.

Signup and signin regenerate the session. The browser stores an HTTP-only `connect.sid` cookie. Development uses SameSite Lax. Production uses SameSite None and Secure, so use HTTPS. Configure `CLIENT_URL` to match the frontend origin and enable credentials on the shared Axios instance, including auth requests.

```ts
const api = axios.create({ baseURL: serverUrl + "/api", withCredentials: true });
const { data: currentUser } = await api.get("/users/profile");
```

Sessions and the shared in-memory A/C data reset when the server restarts.
When `DATABASE_CONNECTION_STRING` is configured, quiz settings and D's attempt
records persist in MongoDB. Fixture credentials and the session configuration
are retained for this phase.

## Courses and enrollment

| Method and path | Request | Response and access |
| --- | --- | --- |
| `GET /courses` | No body | Public course catalog |
| `GET /courses/:courseId` | No body | Course with owner, enrolled-student, or admin access |
| `GET /users/:userId/courses` | Use `current` or your own ID | Faculty see owned courses. Other roles see their enrolled courses. |
| `POST /users/current/courses` | Course fields with `name` required | Created course. Faculty and admins only. |
| `PUT /courses/:courseId` | Partial course fields | Updated course. Faculty owner or admin only. |
| `DELETE /courses/:courseId` | No body | Deletes the course, enrollments, modules, and assignments. Faculty owner or admin only. |
| `POST /users/:uid/courses/:cid` | No body. Use `current` or your own ID. | Enrollment `{ _id, user, course }`. Repeating the request returns the existing enrollment. |
| `DELETE /users/:uid/courses/:cid` | No body. Use `current` or your own ID. | Removes your enrollment if present. |

Course objects include `_id`, `owner` (a user ID), `name`, `number`, `description`, `startDate`, `endDate`, `department`, `credits`, and `image`. The server sets `owner` from the creation session and ignores it in course request bodies. Creator auto-enrollment remains for compatibility. Self-enrollment is open to authenticated users for existing courses. Faculty ownership survives unenrollment, and a faculty enrollment gives neither ownership nor private course access. TAs have no staff privilege under this policy. Admins can manage and read any course, while their dashboard continues to list their enrollments.

Seed ownership preserves the existing course IDs and enrollments.

| Course ID | Faculty owner ID | Basis |
| --- | --- | --- |
| `1234` | `678` | Only faculty enrollee |
| `2345` | `789` | Only faculty enrollee |
| `3456` | `678` | Both faculty were enrolled. Assigned to the first in seed enrollment order. |
| `CS9999` | `789` | No faculty enrollments. Assigned to the second faculty member for sample-course coverage. |

## Modules and assignments

- `GET /courses/:courseId/modules` and `GET /courses/:courseId/assignments` require course access.
- `POST /courses/:courseId/modules` and `POST /courses/:courseId/assignments` require a faculty owner or admin.
- `PUT` and `DELETE` on `/modules/:moduleId` and `/assignments/:assignmentId` check management permission using the stored resource's course. For duplicate assignment IDs, pass `?courseId=…` to select the record. A missing selector for an ambiguous ID returns 409. The selected record's stored course is still checked.

## Quiz management

Read access follows course membership. Students see published quizzes and
their own latest score. Only the owning faculty member or an admin can create,
update, or delete quizzes.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET /courses/:courseId/quizzes` | No body | `{ canManage, quizzes }` for this course. |
| `POST /courses/:courseId/quizzes` | Optional settings, or `{}` for a new draft | Created quiz (201). |
| `GET /courses/:courseId/quizzes/:quizId` | No body | Quiz, settings, question summary, and latest attempt summary. |
| `PUT /courses/:courseId/quizzes/:quizId` | Quiz settings to change | Updated quiz. Set `published` to change publication. |
| `DELETE /courses/:courseId/quizzes/:quizId` | No body | Removes the quiz and its related questions and attempts (204). |

The quiz uses D’s `multipleAttempts` and `maxAttempts` fields. The
server derives `accessCodeRequired` from `accessCode` and omits the code
from student responses. `showCorrectAnswersAt` is an optional date when
`showCorrectAnswers` is enabled. The question DAO calculates
`questionCount` and `totalPoints`. The latest attempt summary contains
`score`, `possiblePoints`, `submittedAt`, and `attemptNumber` or is
`null`. Student answers and answer keys are excluded from these endpoints.

Set `DATABASE_CONNECTION_STRING` to store quiz settings and D's quiz attempts in MongoDB.
Without a connection string the API uses the existing in-memory data for
development, including the QZ101 fixture. New MongoDB collections start
with an empty quiz list. Attempt records include the question and answer-key
snapshot captured when the attempt begins, so in-progress and submitted attempts
can be restored after a server restart. C’s editable questions and A’s courses
and sessions continue to use the shared server’s existing storage.

## Faculty question editing

All question editor routes require the owning faculty member or an admin. The
server finds the quiz and uses its course ID when checking ownership.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET /quizzes/:quizId/questions` | No body | Questions with answer settings for the editor. |
| `POST /quizzes/:quizId/questions` | Question draft | Created question (201). |
| `PUT /quizzes/:quizId/questions/:questionId` | Full question draft | Updated question with the same ID. |
| `DELETE /quizzes/:quizId/questions/:questionId` | No body | No content (204). |

Drafts include `title`, `prompt` (HTML), and `points`. Multiple choice uses
`type: "multiple-choice"`, `options: [{id, text}]`, and `correctOptionId`.
True/false uses `type: "true-false"` and a boolean `correctAnswer`. Fill in
the blank uses `type: "fill-in-the-blank"`, `acceptedAnswers`, and `ignoreCase`.
The editor returns `_id` and `quizId` along with the draft fields.

The question DAO stores student-facing questions and grading keys in the shared
quiz store. For quiz listings, its `getQuestionSummary(quizId)` returns
`{ questionCount, totalPoints }`.

## Quiz attempts and faculty preview

In-memory mode includes the `QZ101` integration fixture in course `1234`.
The take response uses `MULTIPLE_CHOICE`, `TRUE_FALSE`, and `FILL_IN_BLANK`.
Multiple-choice options are returned as `choices: [{_id, text}]`.
Attempts use the questions and answer keys present when the attempt began.
New attempts and faculty preview use the current question set.
Question edits still reset when the server restarts because C's question DAO is
in memory. D's attempts persist when `DATABASE_CONNECTION_STRING` is configured;
without it, attempts also reset with the process.

| Method and path | Request | Response and access |
| --- | --- | --- |
| `GET /courses/:courseId/quizzes/:quizId/take` | No body | Student-safe quiz, questions, eligibility, and the signed-in student's active attempt. Requires student enrollment and never exposes the answer key. |
| `POST /courses/:courseId/quizzes/:quizId/attempts` | `{ accessCode? }` | Starts an attempt or returns the student's existing active attempt. Checks publication, availability, access code, and remaining attempts. |
| `PUT /quiz-attempts/:attemptId/answers` | `{ answers }` | Saves answers while the owned attempt is in progress and within its time limit. |
| `POST /quiz-attempts/:attemptId/submit` | `{ answers }` | Atomically locks the attempt, grades on the server, and returns per-question and total results. A submission after the time limit or `availableUntil` is recorded as `EXPIRED`. Repeated submission returns 409. |
| `GET /quizzes/:quizId/attempts/latest` | No body | Latest submitted or expired result for the signed-in student, or `null`. |
| `GET /quizzes/:quizId/attempts` | No body | Submitted and expired attempts for the signed-in student, newest attempt first. |
| `POST /quizzes/:quizId/preview` | `{ answers }` | Faculty owner or admin preview result. It is graded but never saved and does not consume a student attempt. |

Answers use exactly one value field based on the question type:

```ts
type AttemptAnswer =
  | { questionId: string; selectedChoiceId: string }
  | { questionId: string; booleanAnswer: boolean }
  | { questionId: string; textAnswer: string };
```

Attempt states are `IN_PROGRESS`, `SUBMITTED`, and `EXPIRED`. `SUBMITTED` and `EXPIRED` both consume an attempt. A student can only read and mutate their own records. Submitted and expired answers are immutable. Correct answers appear in results only when the quiz enables `showCorrectAnswers`.
When `lockQuestionsAfterAnswering` is enabled, both answer-save and submission requests must preserve every answer already stored for the attempt.

Fill-in grading trims surrounding whitespace and accepts any configured answer.
Letter case is ignored when the teacher enables `ignoreCase`. When correct
answers are enabled, the fill-in result uses the existing `{ questionId, textAnswer }`
shape and displays the first configured answer.

## Shared authorization helpers

Import these functions from `Kambaz/http.ts`. `Database` is the shared database shape and `Course` is its course record type. Stop the handler immediately when a guard fails because it has already sent the error response.

| Signature | Success | Failure |
| --- | --- | --- |
| `requireUser(req: Request, res: Response): Omit<User, "password"> \| undefined` | Session user | Sends 401, returns `undefined` |
| `requireFaculty(req: Request, res: Response): boolean` | `true` for faculty or admin | Sends 401 or 403, returns `false` |
| `requireCourseOwner(req: Request, res: Response, db: Database, courseId: string): Course \| undefined` | Stored course for its faculty owner or an admin | Sends 401, 403, or 404, returns `undefined` |
| `requireCourseAccess(req: Request, res: Response, db: Database, courseId: string): Course \| undefined` | Stored course for its faculty owner, an enrolled student, or an admin | Sends 401, 403, or 404, returns `undefined` |

```ts
// Course-scoped read
const course = requireCourseAccess(req, res, db, req.params.courseId);
if (!course) return;
// Use course._id to query records for the authorized course.

// Existing resource write after authentication and stored-resource lookup
const managedCourse = requireCourseOwner(req, res, db, storedResource.course);
if (!managedCourse) return;
// Apply the validated update to storedResource.
```

Members B, C, and D should use the management guard for instructor writes and the access guard for student-facing course content. For existing resources, authenticate first, resolve the resource and its stored course, then authorize against that course. Apply feature-specific checks in addition to course access, including student ownership of submissions, publication and availability, and omission of answer data from student responses.

## Errors

Authorization and route-handler errors use `{ "message": "…" }`. HTTP 400 covers invalid inputs, 401 covers missing authentication or invalid signin credentials, 403 covers insufficient permissions, 404 covers missing resources, and 409 covers ambiguous assignment IDs. Authentication is checked before protected resource lookup. Session failures can return 500. Express-generated errors such as malformed JSON can use the framework's default format.

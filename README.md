# Garden Genius

Garden Genius helps you explore ideas for your outdoor space. Upload a photo of your garden to get an AI-generated redesign along with practical planting and design suggestions.

## Tech Stack

- Next.js 16 (App Router) and React 19
- TypeScript for the frontend; JavaScript for API routes
- Tailwind CSS 4
- OpenAI API for garden image transformations and written suggestions
- Vitest for tests and ESLint for linting

## How the frontend and backend fit together

Garden Genius runs the React interface and the API in one Next.js project.
The browser sends the photo to the Next.js server. The server talks to

### Where to find the code

```text
garden-genius3/
├── app/
│   ├── page.tsx                  Home page
│   └── api/                      Server-side routes and helpers
│       ├── visualise/
│       │   ├── route.js          Validate the photo and start both jobs
│       │   ├── [jobId]/
│       │   │   ├── route.js      Retrieve job status and output
│       │   │   └── cancel/       Cancel a job
│       │   └── usage/            Check the OpenAI budget
│       ├── generate/             Separate generation endpoint
│       └── _lib/                 Shared backend helpers
├── components/                   Reusable interface components
├── lib/
│   ├── pollJob.ts                Check progress and request cancellation
│   └── beforeImage.ts            Keep the original photo for comparison
└── public/                       Static images and assets
```

### What happens after an upload?

This diagram follows a successful request. Each job ID lets the browser
check one task while OpenAI continues working on the other.

```mermaid
sequenceDiagram
    actor User
    participant F as Browser
    participant B as Next.js server
    participant O as OpenAI
    User->>F: Choose a garden photo
    F->>F: Prepare and compress the photo
    F->>B: POST /api/visualise
    B->>B: Validate the upload
    B->>O: Does the photo show a garden?
    O-->>B: Yes
    par Image job
        B->>O: Request a redesign
        O-->>B: Image job ID
    and Text job
        B->>O: Request gardening suggestions
        O-->>B: Text job ID
    end
    B-->>F: Return both job IDs
    loop For each pending job
        F->>B: GET /api/visualise/[jobId]
        B->>O: Retrieve job by ID
        O-->>B: Status or completed output
        B-->>F: Status or completed output
    end
    F-->>User: Show the redesign when the image is ready
```

The repeated status checks are called **polling**. The browser uses
[`pollJob.ts`](lib/pollJob.ts) to poll the jobs independently. The results
page displays the image as soon as it arrives. It currently stores the
generated suggestions in React state without displaying them.

### How a browser request reaches the backend

In [`transformed-view.tsx`](app/transformed/transformed-view.tsx), the
browser puts the photo in a form field named `image` and sends it to the API.

```typescript
const formData = new FormData();
formData.append("image", await prepareUpload(file));

const response = await fetch("/api/visualise", {
  method: "POST",
  body: formData,
});
```

Next.js maps that URL and HTTP method to the `POST` function in
[`app/api/visualise/route.js`](app/api/visualise/route.js). After validation,
the server starts both jobs and returns their IDs as JSON.

```javascript
const [imageJob, textJob] = await Promise.all([
  startImageJob({ imageUrl }),
  startTextJob({ imageUrl }),
]);

return Response.json({
  imageJobId: imageJob.id,
  textJobId: textJob.id,
});
```

### Who handles each step?

| Frontend | Backend | OpenAI |
| --- | --- | --- |
| Accept the photo and prepare it for upload | Validate the file and request a garden check | Determine whether the image shows a garden |
| Show loading progress | Keep the API key private and start both jobs | Generate the redesign and suggestions |
| Poll each job and display the redesign | Retrieve status and results by job ID | Return progress or completed output |

### Where the data lives

The current transformation flow uses no dedicated application database.

- The browser uses [session storage](lib/beforeImage.ts) to keep a copy of the original photo for comparison.
- OpenAI processes the background jobs. The server retrieves their results by ID.
- React state holds the results while the page is open.

If Garden Genius adds accounts and saved designs, the server could store
user and design records in a database and save photos in cloud storage.
The diagram below shows that possible future setup.

```mermaid
flowchart LR
    Browser["React frontend"] <--> Server["Next.js API"]
    Server <--> AI["OpenAI"]
    Server <--> DB[("Database · Users and designs")]
    Server <--> Storage["Cloud storage · Garden photos"]
    style Browser fill:#e4f5e9,stroke:#39965b,color:#153e25
    style Server fill:#e2efff,stroke:#4085cf,color:#163b66
    style AI fill:#f1e5ff,stroke:#9254cc,color:#492477
    style DB fill:#ffe2c2,stroke:#db8936,color:#513214
    style Storage fill:#fff3bd,stroke:#c8a627,color:#433c10
```

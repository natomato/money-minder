import type { ActionFunctionArgs } from "@remix-run/node";
import type { User, /*Timeline*/ } from "@prisma/client";
import { json, redirect } from "@remix-run/node";
import { Form, useActionData } from "@remix-run/react";
// import { useEffect, useRef } from "react";

import { requireUserId } from "~/session.server";

interface TimelineOptions {
  title?: string;
  userId: User['id'];
}

interface Timeline {
  id: string,
  userId: User['id'],
  title: string;
  events: any[];
  createdAt: Date;
}

function generateRandomString(): string {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const charactersLength = characters.length;

  for (let i = 0; i < 5; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }

  return result;
}

function createTimeline({ title = 'basic', userId }: TimelineOptions): Timeline {
  const id = generateRandomString()
  return {
    id,
    userId,
    title,
    events: [],
    createdAt: new Date(),
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const userId = await requireUserId(request);

  const formData = await request.formData();
  const title = formData.get("title");

  if (typeof title !== "string" || title.length === 0) {
    return json(
      { errors: { body: null, title: "Title is required" } },
      { status: 400 },
    );
  }

  const timeline = await createTimeline({ title, userId });

  return redirect(`/bottomline/${timeline.id}`);
};

export default function NewTimelinePage() {
  // const actionData = useActionData<typeof action>();
  // const titleRef = useRef<HTMLInputElement>(null);
  // const bodyRef = useRef<HTMLTextAreaElement>(null);
  //
  // useEffect(() => {
  //   if (actionData?.errors?.title) {
  //     titleRef.current?.focus();
  //   } else if (actionData?.errors?.body) {
  //     bodyRef.current?.focus();
  //   }
  // }, [actionData]);

  return (
    <Form
      method="post"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
      }}
    >
      <div>
        <p>Create a form to build a new timeline</p>
      </div>

      <div className="text-right">
        <button
          type="submit"
          className="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 focus:bg-blue-400"
        >
          Save
        </button>
      </div>
    </Form>
  );
}

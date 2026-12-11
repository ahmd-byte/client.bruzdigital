const timeZone = "Asia/Kuala_Lumpur";
const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone });
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone,
});

export const formatDate = (value: string) => date.format(new Date(value));
export const formatDateTime = (value: string) => dateTime.format(new Date(value));

/** Pages are rendered afresh for every request, so reading the clock there is safe. */
export const currentTime = () => Date.now();

/** Today in Malaysia as YYYY-MM-DD, to compare with dates that have no time. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

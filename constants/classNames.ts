const textinput = "border rounded-xl my-2 text-light-content-primary dark:text-dark-content-primary border-light-content-primary dark:border-dark-content-primary"
const button = "mx-1 min-w-[48px] h-12 px-3 rounded-xl items-center justify-center"
const secondaryButton = `flex ${button} ml-2 bg-light-surface-sunken dark:bg-dark-surface-elevated border shadow-sm`

export const className = {
  container: "flex-1 p-4 bg-light-surface-main dark:bg-dark-surface-main",
  header: "flex-row min-h-[52px] items-center justify-between mb-4",
  card: "bg-light-surface-elevated dark:bg-dark-surface-elevated rounded-2xl shadow-md border border-light-outline-default dark:border-dark-outline-default",
  item: "flex-row min-h-[45px] items-center justify-between px-3 py-2 border-b",
  text: {
    heading1: "text-3xl font-bold text-light-content-accent dark:text-dark-content-accent",
    heading2: "text-2xl font-bold text-light-content-primary dark:text-dark-content-primary",
    heading3: "text-xl font-bold text-light-content-primary dark:text-dark-content-primary",
    subheading: "text-lg font-semibold text-light-content-primary dark:text-dark-content-primary",
    subheading2: "font-semibold text-light-content-primary dark:text-dark-content-primary",
    paragraph: "text-m text-light-content-secondary dark:text-dark-content-secondary",
    note: "text-sm text-light-content-tertiary dark:text-dark-content-tertiary",
    footnote: "text-xs text-light-content-tertiary dark:text-dark-content-tertiary",
    item: "text-lg text-light-content-onAccent dark:text-dark-content-onAccent",
    strong: "text-2xl font-semibold text-light-content-primary dark:text-dark-content-primary",
    strong2: "text-lg font-semibold text-light-content-primary dark:text-dark-content-primary",
    destructive: "text-lg font-semibold text-light-content-negative dark:text-red-300",
    onAccent: "text-light-content-onAccent dark:text-dark-content-onAccent text-center text-lg font-medium",
  },
  input: {
    picker: `${textinput}`,
    textinput: `p-3 ${textinput}`,
  },
  button: {
    submit: `flex-1 ${button}`,
    cancel: `flex-1 ${button}`,
    primary: `flex ${button} ml-2 bg-light-content-accent dark:bg-dark-content-accent border border-light-outline-default/40 dark:border-dark-outline-default/60 shadow-sm`,
    secondary: `${secondaryButton} border-light-outline-default/60 dark:border-dark-outline-default/70`,
    destructive: `${secondaryButton} border-light-content-negative/60 dark:border-red-400/70`,
    icon: "min-w-[48px] min-h-[48px] items-center justify-center rounded-xl",
    end: `${button}`
  },
};

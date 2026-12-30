const divider = "border-light-outline-default dark:border-dark-outline-default";
const controlOutline = "border-light-outline-control dark:border-dark-outline-control";
const raised = "bg-light-surface-elevated dark:bg-dark-surface-elevated";
const inset = "bg-light-surface-sunken dark:bg-dark-surface-sunken";
const selected = "bg-light-surface-selected dark:bg-dark-surface-selected";
const press = "active:bg-light-surface-selected dark:active:bg-dark-surface-selected";
const shadow = "shadow-light-shadow dark:shadow-dark-shadow";
const disabledText = "text-light-content-disabled dark:text-dark-content-disabled";
const textinput = `border rounded-xl my-2 ${inset} ${controlOutline} focus:border-light-outline-focus dark:focus:border-dark-outline-focus text-light-content-primary dark:text-dark-content-primary`;
const button = "mx-1 min-w-[48px] h-12 px-3 rounded-xl items-center justify-center";
const secondaryButton = `flex ${button} ml-2 ${inset} ${press} border ${controlOutline} shadow-sm ${shadow}`;

export const className = {
  container: "flex-1 p-4 bg-light-surface-main dark:bg-dark-surface-main",
  header: "flex-row min-h-[52px] items-center justify-between mb-4",
  card: `${raised} rounded-2xl shadow-md ${shadow} border ${divider}`,
  item: `flex-row min-h-[45px] items-center justify-between px-3 py-2 border-b ${divider} ${raised}`,
  surface: { raised, inset, selected, press, shadow },
  outline: { divider, control: controlOutline },
  text: {
    heading1: "text-3xl font-bold text-light-content-accent dark:text-dark-content-accent",
    heading2: "text-2xl font-bold text-light-content-primary dark:text-dark-content-primary",
    heading3: "text-xl font-bold text-light-content-primary dark:text-dark-content-primary",
    subheading: "text-lg font-semibold text-light-content-primary dark:text-dark-content-primary",
    subheading2: "font-semibold text-light-content-primary dark:text-dark-content-primary",
    paragraph: "text-m text-light-content-secondary dark:text-dark-content-secondary",
    note: "text-sm text-light-content-tertiary dark:text-dark-content-tertiary",
    footnote: "text-xs text-light-content-tertiary dark:text-dark-content-tertiary",
    item: "text-lg text-light-content-primary dark:text-dark-content-primary",
    strong: "text-2xl font-semibold text-light-content-primary dark:text-dark-content-primary",
    strong2: "text-lg font-semibold text-light-content-primary dark:text-dark-content-primary",
    error: "text-light-content-error dark:text-dark-content-error",
    destructive: "text-lg font-semibold text-light-content-error dark:text-dark-content-error",
    onAccent: "text-light-content-onAccent dark:text-dark-content-onAccent text-center text-lg font-medium",
    disabled: disabledText,
    outflow: "text-light-content-outflow dark:text-dark-content-outflow",
    receivable: "text-light-content-receivable dark:text-dark-content-receivable",
  },
  input: {
    picker: textinput,
    textinput: `p-3 ${textinput}`,
  },
  button: {
    submit: `flex-1 ${button}`,
    cancel: `flex-1 ${button}`,
    primary: `flex ${button} ml-2 bg-light-content-accent dark:bg-dark-content-accent active:scale-95 shadow-sm ${shadow}`,
    secondary: secondaryButton,
    destructive: `${secondaryButton} border-light-content-error dark:border-dark-content-error`,
    disabled: `flex ${button} ml-2 ${inset} border ${controlOutline}`,
    icon: `min-w-[48px] min-h-[48px] items-center justify-center rounded-xl ${press}`,
  },
};

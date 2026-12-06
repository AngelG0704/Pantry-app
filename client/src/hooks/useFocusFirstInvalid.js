import { useEffect } from 'react';

// After a failed submit, puts focus on the first field marked aria-invalid, so a keyboard
// or screen reader user lands on the problem (its message is read as the field's
// description) instead of staying on a button. A problem with no field, such as a wrong
// password, is an alert and leaves focus where it is. Pass the object that holds the
// errors: a new object on every failed submit is what runs this again.
export function useFocusFirstInvalid(formRef, errors) {
  useEffect(() => {
    formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [formRef, errors]);
}

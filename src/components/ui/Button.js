import React from 'react';
import './Button.css';

function joinClassNames(...classNames) {
  return classNames.filter(Boolean).join(' ');
}

export const Button = React.forwardRef(function Button({
  as: Component = 'button',
  variant = 'secondary',
  size = 'md',
  className,
  type,
  ...props
}, ref) {
  const isNativeButton = Component === 'button';
  const sizeClassName = variant === 'text' ? null : `ui-button-${size}`;

  return (
    <Component
      ref={ref}
      className={joinClassNames(
        'ui-button',
        `ui-button-${variant}`,
        sizeClassName,
        className,
      )}
      {...(isNativeButton ? { type: type || 'button' } : null)}
      {...props}
    />
  );
});

export const IconButton = React.forwardRef(function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  className,
  children,
  ...props
}, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={joinClassNames(
        'ui-icon-button',
        `ui-icon-button-${variant}`,
        `ui-icon-button-${size}`,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

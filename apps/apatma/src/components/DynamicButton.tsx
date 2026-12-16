'use client';

import {
  AnimatePresence,
  type HTMLMotionProps,
  motion,
  useReducedMotion,
} from 'motion/react';
import {
  forwardRef,
  type Key,
  type ReactNode,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Loader2 } from 'lucide-react';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type DynamicButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'dark'
  | 'success';

export type DynamicButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const uiEaseOut = [0.23, 1, 0.32, 1] as const;

export type DynamicButtonProps = Omit<
  HTMLMotionProps<'button'>,
  'animate' | 'children' | 'initial' | 'ref' | 'transition'
> & {
  children: string;
  icon?: ReactNode;
  stateKey?: Key;
  variant?: DynamicButtonVariant;
  size?: DynamicButtonSize;
  width?: 'content' | 'full';
  loading?: boolean;
};

const buttonClasses: Record<DynamicButtonVariant, string> = {
  primary:
    'border-slate-900 bg-slate-900 text-white hover:bg-slate-800 dark:border-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 shadow-xs',
  dark:
    'border-slate-900 bg-slate-900 text-white hover:bg-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 shadow-xs',
  secondary:
    'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800 shadow-2xs',
  outline:
    'border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs',
  success:
    'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs',
};

const sizeClasses: Record<DynamicButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs rounded-lg gap-1.5 font-bold',
  sm: 'h-8 px-3.5 text-xs rounded-xl gap-2 font-bold',
  md: 'h-9 px-4 text-xs rounded-xl gap-2 font-bold',
  lg: 'h-10 px-5 text-sm rounded-xl gap-2.5 font-bold',
};

function getButtonClassName({
  className,
  variant = 'primary',
  size = 'md',
}: {
  className?: string;
  variant?: DynamicButtonVariant;
  size?: DynamicButtonSize;
}) {
  return [
    'inline-flex cursor-pointer items-center justify-center border uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed',
    buttonClasses[variant] || buttonClasses.primary,
    sizeClasses[size] || sizeClasses.md,
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export const DynamicButton = forwardRef<HTMLButtonElement, DynamicButtonProps>(
  function DynamicButton(
    {
      children,
      className,
      icon,
      stateKey,
      type = 'button',
      variant = 'primary',
      size = 'md',
      width = 'content',
      loading = false,
      disabled,
      ...props
    },
    forwardedRef
  ) {
    const shouldReduceMotion = useReducedMotion();
    const buttonRef = useRef<HTMLButtonElement>(null);
    const measureRef = useRef<HTMLSpanElement>(null);
    const measurementSignatureRef = useRef('');
    const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

    const activeIcon = loading ? (
      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
    ) : (
      icon
    );

    const iconKey = stateKey ?? (loading ? 'loading' : children);
    const measurementSignature = [
      children,
      className,
      activeIcon ? 'icon' : 'no-icon',
      stateKey,
      variant,
      size,
      loading ? 'loading' : 'idle',
    ].join('\0');

    const shouldMeasureWidth = width === 'content';
    const widthTransition = shouldReduceMotion
      ? { duration: 0 }
      : { bounce: 0, duration: 0.26, type: 'spring' as const };
    const contentTransition = {
      duration: shouldReduceMotion ? 0.16 : 0.18,
      ease: uiEaseOut,
    };
    const contentVisible = { opacity: 1, transform: 'translateY(0px)' };
    const contentInitial = shouldReduceMotion
      ? { opacity: 0, transform: 'translateY(0px)' }
      : { opacity: 0, transform: 'translateY(8px)' };
    const contentExit = shouldReduceMotion
      ? { opacity: 0, transform: 'translateY(0px)' }
      : { opacity: 0, transform: 'translateY(-8px)' };

    useImperativeHandle(
      forwardedRef,
      () => buttonRef.current as HTMLButtonElement
    );

    const syncWidth = useCallback(() => {
      const button = buttonRef.current;
      const measure = measureRef.current;

      if (!button || !measure || !shouldMeasureWidth) {
        return;
      }

      const styles = window.getComputedStyle(button);
      const horizontalPadding =
        Number.parseFloat(styles.paddingLeft || '0') +
        Number.parseFloat(styles.paddingRight || '0') +
        Number.parseFloat(styles.borderLeftWidth || '0') +
        Number.parseFloat(styles.borderRightWidth || '0');
      const nextWidth = Math.ceil(measure.scrollWidth + horizontalPadding);

      setMeasuredWidth((currentWidth) =>
        currentWidth === nextWidth ? currentWidth : nextWidth
      );
    }, [shouldMeasureWidth]);

    useIsomorphicLayoutEffect(() => {
      const measure = measureRef.current;

      if (!measure || !shouldMeasureWidth) {
        setMeasuredWidth(null);
        return;
      }

      syncWidth();

      const observer = new ResizeObserver(syncWidth);
      observer.observe(measure);
      window.addEventListener('resize', syncWidth);

      return () => {
        observer.disconnect();
        window.removeEventListener('resize', syncWidth);
      };
    }, [shouldMeasureWidth, syncWidth]);

    useIsomorphicLayoutEffect(() => {
      if (measurementSignatureRef.current === measurementSignature) {
        return;
      }

      measurementSignatureRef.current = measurementSignature;
      syncWidth();
    }, [measurementSignature, syncWidth]);

    return (
      <motion.button
        {...props}
        animate={
          width === 'content' ? { width: measuredWidth ?? 'auto' } : undefined
        }
        className={getButtonClassName({
          className: [
            'relative overflow-hidden whitespace-nowrap',
            'transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]',
            width === 'full' ? 'w-full' : '',
            className,
          ]
            .filter(Boolean)
            .join(' '),
          variant,
          size,
        })}
        initial={false}
        ref={buttonRef}
        transition={width === 'content' ? { width: widthTransition } : undefined}
        type={type}
        disabled={disabled || loading}
      >
        <span className="relative inline-flex items-center gap-1.5">
          {activeIcon ? (
            <span className="relative inline-grid size-[15px] shrink-0 overflow-hidden">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  animate={contentVisible}
                  className="col-start-1 row-start-1 flex size-[15px] items-center justify-center"
                  exit={contentExit}
                  initial={contentInitial}
                  key={iconKey}
                  transition={contentTransition}
                >
                  {activeIcon}
                </motion.span>
              </AnimatePresence>
            </span>
          ) : null}

          <span className="relative inline-grid overflow-hidden">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                animate={contentVisible}
                className="col-start-1 row-start-1 block"
                exit={contentExit}
                initial={contentInitial}
                key={children}
                transition={contentTransition}
              >
                {children}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inline-flex items-center gap-1.5 opacity-0"
          ref={measureRef}
        >
          {activeIcon ? (
            <span className="flex size-[15px] shrink-0 items-center justify-center">
              {activeIcon}
            </span>
          ) : null}
          <span>{children}</span>
        </span>
      </motion.button>
    );
  }
);

DynamicButton.displayName = 'DynamicButton';

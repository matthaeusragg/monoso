import { className as classes } from '@/constants/classNames';
import React from 'react';
import { TouchableOpacityProps } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { twMerge } from 'tailwind-merge';

export interface CardProps extends TouchableOpacityProps {
  id: string,
  children: React.ReactNode;
  className?: string;
}

export const Card = ({item: {children, id, className = "", ...props }} : {item : CardProps}) => {
  return (
    <TouchableOpacity 
      className={twMerge(`${classes.card} ${classes.surface.press} m-2 p-4 flex justify-end`, className)}
      accessibilityRole={props.onPress ? "button" : undefined}
      {...props}
    >
      {children}
    </TouchableOpacity>
  );
};
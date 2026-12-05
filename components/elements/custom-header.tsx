import { className } from '@/constants/classNames';
import React, { PropsWithChildren, ReactNode } from 'react';
import { Text, View } from 'react-native';

type HeaderProps = PropsWithChildren<{
    name? : string;
    leading?: ReactNode;
}>

const CustomHeader = ({ children, name, leading} : HeaderProps) => {
  return (
    <View className={className.header}>
        <View className="flex-row items-center flex-1 min-w-0">
          {leading && <View className="mr-3">{leading}</View>}
          <Text className={`${className.text.heading1} flex-1`} numberOfLines={1}>{name}</Text>
        </View>
        <View className="flex-row items-center ml-2">
          {children}
        </View>
      </View>
      );
};

export default CustomHeader;

import { className } from '@/constants/classNames';
import { PropsWithChildren, ReactNode } from 'react';
import { Text, View } from 'react-native';

type HeaderProps = PropsWithChildren<{
    name? : string;
    leading?: ReactNode;
    headingSize?: 'heading1' | 'heading2';
}>

const CustomHeader = ({ children, name, leading, headingSize = 'heading2'} : HeaderProps) => {
  return (
    <View className={className.header}>
        <View className="flex-row items-center flex-1 min-w-0">
          {leading && <View className="mr-3">{leading}</View>}
          <Text className={`${className.text[headingSize]} flex-1`} numberOfLines={1}>{name}</Text>
        </View>
        <View className="flex-row items-center ml-2">
          {children}
        </View>
      </View>
      );
};

export default CustomHeader;

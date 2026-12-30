import { useAppTheme } from '@/hooks/use-app-theme';
import { className } from '@/constants/classNames';
import React, { useState } from 'react';
import { Text, View, ViewProps } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { IconSymbol } from '../ui/icon-symbol';

interface ExpandableRowProps extends React.PropsWithChildren<ViewProps> {
  title: string,
  expanded_initially?: boolean
}

const ExpandableRow = ({children, title, expanded_initially=false, ...props} : ExpandableRowProps) => {
  const themeColors = useAppTheme();
  const [ expanded, setExpanded ] = useState(expanded_initially);
  return (
    <View {...props}>
        <TouchableOpacity
            className="flex-row items-center py-1 my-3 border-b border-light-outline-default dark:border-dark-outline-default"
            onPress={() => setExpanded(!expanded)}        
        >
            <Text className={className.text.paragraph}>{title}</Text>
            <IconSymbol size={28} name = {expanded ? "chevron.up" : "chevron.down"} color={themeColors.content.secondary}/>
        </TouchableOpacity>
        {expanded && children}
    </View>
  )
};

export default ExpandableRow;